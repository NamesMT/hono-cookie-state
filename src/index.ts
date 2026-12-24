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

const COOKIE_PREFIXES = { none: '', secure: '__Secure-', host: '__Host-' } as const

interface SealedState<T> {
  data?: T
  metadata?: Record<string, any>
  /** Full name of the cookie this was sealed for. Absent in cookies written by 0.2.0 and older. */
  cookie?: string
}

/** Unseals a cookie value, rejecting one that was sealed for a different cookie. */
async function openCookie<T>(sealed: string, secrets: readonly string[], name: string): Promise<SealedState<T> & { outdated: boolean }> {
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
    return { ...state, outdated: index > 0 }
  }
  throw failure
}

/** Returns the value as the cookie would give it back: JSON drops `undefined`, stringifies dates, etc. */
function toStored<V>(value: V): V {
  return JSON.parse(JSON.stringify({ value })).value
}

/** Lifetime of the seal in milliseconds, matching when the browser drops the cookie. 0 means no expiry. */
function sealTtl({ maxAge, expires }: CookieOptions = {}): number {
  if (maxAge)
    return maxAge * 1000
  return expires ? expires.getTime() - Date.now() : 0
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
   * Create class instances inside this function: an instance defined outside it is shared between visitors.
   */
  initData?: (c: Context) => Awaitable<T>

  /**
   * Whether a visit extends the cookie once half of `cookieOptions.maxAge` has passed, or less than
   * 16 minutes are left. A cookie without `maxAge` has nothing to extend.
   *
   * Turn it off to end a session `maxAge` after its last change, however active the visitor is.
   *
   * @default true
   */
  autoRefreshSession?: boolean

  cookieOptions?: CookieOptions

  /**
   * Called when a received cookie is rejected (expired, tampered with, sealed with an unknown
   * secret or for another cookie). The request then continues with fresh state, unless this throws.
   */
  onUnsealError?: (error: Error, c: Context) => Awaitable<void>
}
export function createCookieState<T extends Record<string, any>, K extends string>({ key, cookieKey, secret, initData, autoRefreshSession = true, cookieOptions, onUnsealError }: CreateCookieStateParams<T> & { key: K }): MiddlewareHandler<{
  Variables: { [key in K]: CookieState<T> }
}> {
  // The context variable stays keyed by `key`, the cookie name may differ
  const cookieName = cookieKey ?? key
  const sentName = COOKIE_PREFIXES[cookieOptions?.prefix ?? 'none'] + cookieName
  // Renew at half the lifetime, so regular visitors keep their state without a new cookie on every request.
  // At least 16 minutes, so short sessions do not end between two visits
  const renewBefore = Math.max(16 * 60, (cookieOptions?.maxAge ?? 0) / 2)

  return createMiddleware(async (c, next) => {
    const envs = env(c) as Record<string, string | undefined>
    const resolvedSecret = typeof secret === 'function' ? secret(envs) : secret ?? envs.COOKIE_STATE_SECRET
    const secrets = Array.isArray(resolvedSecret) ? resolvedSecret : [resolvedSecret]
    const minimum = Math.max(sealDefaults.encryption.minPasswordlength, sealDefaults.integrity.minPasswordlength)
    if (!secrets.length || secrets.some(value => typeof value !== 'string' || value.length < minimum))
      throw new Error(`[createCookieState] Set secret or COOKIE_STATE_SECRET to a random string of at least ${minimum} characters`)

    const pDCookie = getCookie(c, cookieName, cookieOptions?.prefix)
    const pD = pDCookie
      ? await openCookie<T>(pDCookie, secrets, sentName).catch(async (error): Promise<SealedState<T> & { outdated?: boolean }> => {
          await onUnsealError?.(error, c)
          return {}
        })
      : null

    const iData = initData ? copyFields(await initData(c) ?? {} as T) : {} as T
    const CSI = new CookieState<T>(pD
      ? { metadata: pD.metadata, data: { ...iData, ...pD.data } }
      : { data: iData })

    c.set(key, CSI)

    // Set refreshSession flag if due for renewal or sealed with an older secret
    if (autoRefreshSession && (pD?.outdated || (CSI.metadata.exp && unix() + renewBefore > CSI.metadata.exp)))
      CSI.refreshSession = true

    await next()

    if (CSI.refreshSession || !isDeepEqual(toStored(CSI.data), CSI.dataSnapshot)) {
      CSI.metadata.exp = cookieOptions?.maxAge ? unix() + cookieOptions.maxAge : undefined

      const sealed = await seal(
        {
          metadata: CSI.metadata,
          data: CSI.data,
          cookie: sentName,
        },
        secrets[0],
        { ...sealDefaults, ttl: sealTtl(cookieOptions) },
      )
      const size = sentName.length + sealed.length
      if (size > MAX_COOKIE_SIZE)
        console.warn(`[createCookieState] Cookie "${sentName}" is ${size} bytes. Browsers silently drop cookies over ${MAX_COOKIE_SIZE} bytes, so this update will be lost: store less in it`)

      setCookie(c, cookieName, sealed, cookieOptions)
    }
  })
}
