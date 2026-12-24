import type { Awaitable } from '@namesmt/utils'
import type { Context, MiddlewareHandler } from 'hono'
import type { CookieOptions } from 'hono/utils/cookie'
import { isDeepEqual, unix } from '@namesmt/utils'
import { env } from 'hono/adapter'
import { getCookie, setCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import { seal, defaults as sealDefaults, unseal } from './internal/iron-crypto'

/** Copies plain objects, arrays, dates, maps and sets, so `initData` may return a shared constant. Class instances are kept as is. */
function copy<V>(value: V): V
function copy(value: unknown): unknown {
  if (Array.isArray(value))
    return value.map(copy)
  if (value instanceof Date)
    return new Date(value)
  if (value instanceof Map)
    return new Map(Array.from(value, copy))
  if (value instanceof Set)
    return new Set(Array.from(value, copy))
  const proto = value && typeof value === 'object' ? Object.getPrototypeOf(value) : undefined
  return proto === null || (proto && Object.getPrototypeOf(proto) === null) ? copyFields(value as object) : value
}

function copyFields<V extends object>(value: V): V {
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, copy(v)])) as V
}

/** Browsers ignore a cookie whose name and value together exceed this many bytes. */
const MAX_COOKIE_SIZE = 4096

/** Seconds a sealed value stays valid when neither `maxAge` nor `expires` is set. */
const DEFAULT_LIFETIME = 14 * 24 * 60 * 60

const COOKIE_PREFIXES = { none: '', secure: '__Secure-', host: '__Host-' } as const

interface SealedState<T> {
  data?: T
  metadata?: Record<string, any>
  /** Full name of the cookie this was sealed for. Absent in cookies written by 0.2.0 and older. */
  cookie?: string
}

interface OpenedState<T> extends SealedState<T> {
  /** Sealed with an older secret. */
  outdated?: boolean
  /** When the seal expires, in milliseconds. 0 means never, as in 0.2.x cookies without `maxAge`. */
  expiresAt?: number
}

/** Unseals a cookie value, rejecting one that was sealed for a different cookie. */
async function openCookie<T>(sealed: string, secrets: readonly string[], name: string): Promise<OpenedState<T>> {
  let failure: unknown
  for (const [index, secret] of secrets.entries()) {
    let state: SealedState<T>
    try {
      state = await unseal(sealed, secret, sealDefaults) as SealedState<T>
    }
    catch (error) {
      failure ??= error
      continue
    }
    if (state.cookie !== undefined && state.cookie !== name)
      throw new Error('Sealed for another cookie')
    return { ...state, outdated: index > 0, expiresAt: Number(sealed.split('*')[5]) }
  }
  throw failure
}

/** Returns the value as the cookie would give it back: JSON drops `undefined`, stringifies dates, etc. */
function toStored<V>(value: V): V {
  return JSON.parse(JSON.stringify({ value })).value
}

/** Headers that describe a response's own body or target, or let caches store it. */
const BODY_HEADERS = [
  'Accept-Ranges',
  'Cache-Control',
  'CDN-Cache-Control',
  'Content-Disposition',
  'Content-Encoding',
  'Content-Language',
  'Content-Length',
  'Content-Location',
  'Content-Range',
  'Content-Type',
  'ETag',
  'Expires',
  'Last-Modified',
  'Location',
  'Surrogate-Control',
  'Transfer-Encoding',
]

/**
 * Stops the handler's response. Hono copies its headers onto the error response, so only those of
 * other middleware, such as CORS, may stay. The response is replaced because a fetched one has read-only headers.
 */
function abandonResponse(c: Context): void {
  const { body, headers } = c.res
  // Assigning over a response would merge its headers back in
  c.res = undefined
  c.res = new Response(null, { headers })
  // `c.header` also clears the copy that older Hono versions keep in the context
  for (const name of BODY_HEADERS)
    c.header(name, undefined)
  body?.cancel().catch(() => {})
}

const LOOPBACK_HOST = /^(?:(?:.+\.)?localhost|127\..+|\[::1\])$/
const HTTPS = /https/i

/**
 * Whether a browser is using plain HTTP, where it ignores `Secure` cookies. The URL alone cannot tell:
 * behind a proxy that handles HTTPS it is `http:` too. Browsers send `Sec-Fetch-*` only to secure
 * origins, so a browser request without it is the evidence.
 */
function isPlainHttp(c: Context): boolean {
  const { protocol, hostname } = new URL(c.req.url)
  return protocol === 'http:'
    && !LOOPBACK_HOST.test(hostname)
    && !HTTPS.test(`${c.req.header('x-forwarded-proto')} ${c.req.header('forwarded')}`)
    && !c.req.header('sec-fetch-mode')
    && (c.req.header('upgrade-insecure-requests') === '1' || !!c.req.header('origin')?.startsWith('http:'))
}

export class CookieState<T extends Record<string, any>> {
  public metadata: Record<string, any> = {}

  public data: T
  public dataSnapshot: T

  public refreshSession = false

  constructor({ data, metadata }: { data: T, metadata?: Record<string, any> }) {
    if (metadata)
      this.metadata = metadata

    this.data = data
    this.dataSnapshot = toStored(data)
  }
}

export type CookieSecret = string | readonly string[]

export interface CreateCookieStateParams<T extends Record<string, any>> {
  /**
   * Main key, used as Hono variable name and default cookie name
   */
  key: string

  /**
   * Name of the cookie
   *
   * @default ${key}
   */
  cookieKey?: string

  /**
   * Random cookie secret of at least 32 characters. If omitted, the middleware
   * reads COOKIE_STATE_SECRET from the runtime environment on each request.
   *
   * To rotate, pass a list with the new secret first: it seals every new cookie, the others are
   * only used to read existing ones. Keep the old secret until its cookies have expired.
   */
  secret?: CookieSecret | ((env: Record<string, string | undefined>) => CookieSecret)

  /**
   * The initial data of the CookieState instance
   *
   * NOTE: This function is run even if there is data from the previous cookie, data is shallow merged together.
   *
   * It is saved only once state changes, so a random value differs on every request until then.
   *
   * Create class instances inside this function: an instance defined outside it is shared between visitors.
   */
  initData?: (c: Context) => Awaitable<T>

  /**
   * Whether a visit renews the cookie once half of its lifetime has passed, or less than 16 minutes
   * are left. The lifetime is `maxAge`, or 14 days without it. A fixed `expires` date is never extended.
   *
   * Turn it off to end a session one lifetime after its last change, however active the visitor is.
   *
   * @default true
   */
  autoRefreshSession?: boolean

  /**
   * Merged over `httpOnly: true`, `secure: true`, `sameSite: 'Lax'` and `path: '/'`.
   *
   * `maxAge` or `expires` limits both the browser's cookie and the sealed value. Without them, the
   * cookie lasts until the browser closes and the sealed value for 14 days.
   */
  cookieOptions?: CookieOptions

  /**
   * Called when a received cookie is rejected (expired, tampered with, sealed with an unknown
   * secret or for another cookie). The request then continues with fresh state, unless this throws.
   */
  onUnsealError?: (error: Error, c: Context) => Awaitable<void>
}
export function createCookieState<T extends Record<string, any>, K extends string>({ key, cookieKey, secret, initData, autoRefreshSession = true, cookieOptions: userOptions, onUnsealError }: CreateCookieStateParams<T> & { key: K }): MiddlewareHandler<{
  Variables: { [key in K]: CookieState<T> }
}> {
  const cookieOptions = {
    ...userOptions,
    httpOnly: userOptions?.httpOnly ?? true,
    secure: userOptions?.secure ?? true,
    sameSite: userOptions?.sameSite ?? 'Lax',
    path: userOptions?.path ?? '/',
  } as CookieOptions

  // The context variable stays keyed by `key`, the cookie name may differ
  const cookieName = cookieKey ?? key
  const sentName = COOKIE_PREFIXES[cookieOptions.prefix ?? 'none'] + cookieName
  // Seconds each write is valid for, unless a fixed `expires` date decides
  const lifetime = cookieOptions.maxAge || (cookieOptions.expires ? undefined : DEFAULT_LIFETIME)
  // Renew at half the lifetime, so regular visitors keep their state without a new cookie on every request.
  // At least 16 minutes, so short sessions do not end between two visits
  const renewBefore = lifetime && Math.max(16 * 60, lifetime / 2)

  const warned = new Set<string>()
  /** Logs each problem once per middleware, as it would repeat on every request. */
  function warnOnce(message: string): void {
    if (!warned.has(message))
      console.warn(message)
    warned.add(message)
  }

  return createMiddleware(async (c, next) => {
    const envs = env(c) as Record<string, string | undefined>
    const resolvedSecret = typeof secret === 'function' ? secret(envs) : secret ?? envs.COOKIE_STATE_SECRET
    const secrets = Array.isArray(resolvedSecret) ? resolvedSecret : [resolvedSecret]
    const minimum = Math.max(sealDefaults.encryption.minPasswordlength, sealDefaults.integrity.minPasswordlength)
    if (!secrets.length || secrets.some(value => typeof value !== 'string' || value.length < minimum))
      throw new Error(`[createCookieState] Set secret or COOKIE_STATE_SECRET to a random string of at least ${minimum} characters`)

    const pDCookie = getCookie(c, cookieName, cookieOptions.prefix)
    const pD = pDCookie
      ? await openCookie<T>(pDCookie, secrets, sentName).catch(async (error): Promise<OpenedState<T>> => {
          await onUnsealError?.(error, c)
          return {}
        })
      : null

    const iData = initData ? copyFields(await initData(c) ?? {} as T) : {} as T
    const CSI = new CookieState<T>(pD
      ? { metadata: pD.metadata, data: { ...iData, ...pD.data } }
      : { data: iData })

    c.set(key, CSI)

    if (pD && (
      // Give cookies from 0.2.x that never expire a limit, even without autoRefreshSession
      pD.expiresAt === 0
      || (autoRefreshSession && (pD.outdated || (renewBefore && pD.expiresAt && Date.now() + renewBefore * 1000 > pD.expiresAt)))
    )) {
      CSI.refreshSession = true
    }

    await next()

    const changed = !isDeepEqual(toStored(CSI.data), CSI.dataSnapshot)
    if (!changed && !CSI.refreshSession)
      return

    CSI.metadata.exp = lifetime && unix() + lifetime
    const sealed = await seal(
      {
        metadata: CSI.metadata,
        data: CSI.data,
        cookie: sentName,
      },
      secrets[0],
      { ...sealDefaults, ttl: lifetime ? lifetime * 1000 : cookieOptions.expires!.getTime() - Date.now() },
    )

    if (sentName.length + sealed.length > MAX_COOKIE_SIZE) {
      const problem = `[createCookieState] Cookie "${sentName}" is over ${MAX_COOKIE_SIZE} bytes, which browsers silently drop.`
      // Losing a change must not go unnoticed. A request that already failed keeps its own error
      if (changed && !c.error) {
        abandonResponse(c)
        throw new Error(`${problem} The state was not saved: store less in it`)
      }
      return warnOnce(`${problem} The visitor keeps the previous one: store less in it`)
    }

    if ((cookieOptions.secure || cookieOptions.prefix) && isPlainHttp(c))
      warnOnce(`[createCookieState] Cookie "${sentName}" is Secure, but the site is used over plain HTTP. Browsers drop it, so state is not kept. Use HTTPS, or set cookieOptions.secure to false`)

    setCookie(c, cookieName, sealed, cookieOptions)
  })
}
