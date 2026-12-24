import type { Context } from 'hono'
import type { CreateCookieStateParams } from '#src/index.js'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCookieState } from '#src/index.js'
import { seal, defaults as sealDefaults } from '#src/internal/iron-crypto.js'

const SECRET = 'a-very-long-secret-string-for-cookie-state-testing-1234567890'
const OTHER_SECRET = 'another-long-secret-string-for-cookie-state-tests-0987654321'

type Data = Record<string, any>
type Options = Partial<Omit<CreateCookieStateParams<Data>, 'key'>>

/** Sends one request through a fresh app; `act` stands in for the route handler. */
async function visit(options: Options, cookie?: string, act: (data: Data) => void = () => {}, { url = '/', headers = {} }: { url?: string, headers?: Record<string, string> } = {}) {
  let data: Data = {}
  const app = new Hono()
    .use(createCookieState<Data, 'state'>({ key: 'state', secret: SECRET, ...options }))
    .get('/', (c) => {
      act(c.var.state.data)
      data = structuredClone(c.var.state.data)
      return c.text('ok')
    })
  const res = await app.request(url, { headers: { ...headers, ...(cookie && { cookie }) } })
  const setCookie = res.headers.get('set-cookie')
  return { res, data, setCookie, cookie: setCookie?.split(';')[0] }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('cookie prefix', () => {
  it.each([['host', '__Host-state='], ['secure', '__Secure-state=']] as const)('reads back the cookie it wrote with prefix %s', async (prefix, name) => {
    const options: Options = { cookieOptions: { prefix, secure: true, path: '/' } }
    const first = await visit(options, undefined, d => void (d.count = 1))
    expect(first.cookie?.startsWith(name)).toBe(true)
    const second = await visit(options, first.cookie)
    expect(second.data).toEqual({ count: 1 })
  })
})

describe('initial data', () => {
  it('does not leak one visitor\'s changes into another through a shared initData object', async () => {
    const shared = { visits: 0, cart: { items: [] as string[] } }
    const options: Options = { initData: () => shared }
    const first = await visit(options, undefined, (d) => {
      d.visits++
      d.cart.items.push('secret item')
    })
    const second = await visit(options)
    expect(second.data).toEqual({ visits: 0, cart: { items: [] } })

    // Nested defaults are still shared after merging with a returning visitor's cookie
    await visit({ initData: () => ({ ...shared, added: shared.cart }) }, first.cookie, d => d.added.items.push('x'))
    expect(shared).toEqual({ visits: 0, cart: { items: [] } })
  })

  it('copies shared dates, maps, sets and a top-level class instance', async () => {
    class State { at = new Date(0); map = new Map([['a', { n: 1 }]]); set = new Set([1]) }
    const shared = new State()
    await visit({ initData: () => shared }, undefined, (d) => {
      d.at.setTime(1)
      d.map.get('a').n = 2
      d.map.set('b', { n: 3 })
      d.set.add(2)
      d.user = 'A'
    })
    expect(shared).toEqual(new State())
  })

  it('keeps non-plain values from initData usable', async () => {
    const at = new Date(0)
    const { data } = await visit({ initData: () => ({ at, list: [new Map([[1, 2]])] }) })
    expect(data).toEqual({ at, list: [new Map([[1, 2]])] })
  })
})

describe('change detection', () => {
  it.each([
    ['undefined', () => ({ name: undefined })],
    ['NaN', () => ({ ratio: Number.NaN })],
    ['a Date', () => ({ at: new Date(0) })],
    ['a Map', () => ({ map: new Map() })],
  ])('does not rewrite the cookie for unchanged state holding %s', async (_, initData) => {
    expect((await visit({ initData })).setCookie).toBeNull()
  })

  it('still saves state replaced with undefined', async () => {
    const { cookie } = await visit({}, undefined, d => void (d.count = 1))
    const app = new Hono()
      .use(createCookieState<Data, 'state'>({ key: 'state', secret: SECRET }))
      .get('/', (c) => {
        c.var.state.data = undefined as any
        return c.text('ok')
      })
    const cleared = await app.request('/', { headers: { cookie: cookie! } })
    expect(cleared.status).toBe(200)
    expect((await visit({}, cleared.headers.get('set-cookie')!.split(';')[0])).data).toEqual({})
  })
})

describe('expiry', () => {
  it('stops accepting a copied cookie once cookieOptions.expires has passed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const options: Options = { cookieOptions: { expires: new Date(Date.now() + 3600_000) } }
    const { cookie } = await visit(options, undefined, d => void (d.user = 'a'))
    expect((await visit(options, cookie)).data).toEqual({ user: 'a' })
    vi.setSystemTime(Date.now() + 2 * 3600_000)
    expect((await visit(options, cookie)).data).toEqual({})
  })

  it('lets maxAge win over expires, as browsers do', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const options: Options = { cookieOptions: { maxAge: 7200, expires: new Date(Date.now() + 60_000) } }
    const { cookie } = await visit(options, undefined, d => void (d.user = 'a'))
    vi.setSystemTime(Date.now() + 3600_000)
    expect((await visit(options, cookie)).data).toEqual({ user: 'a' })
  })
})

describe('renewal', () => {
  const MINUTE = 60_000
  const HOUR = 60 * MINUTE
  const DAY = 24 * HOUR

  /** Creates the state at 0, then only reads it at each given time. Returns whether each visit was sent a new cookie. */
  async function readAt(maxAge: number, times: number[], options: Options = {}) {
    vi.useFakeTimers({ toFake: ['Date'], now: 0 })
    const all: Options = { cookieOptions: { maxAge: maxAge / 1000 }, ...options }
    let { cookie } = await visit(all, undefined, d => void (d.user = 'a'))
    const renewed: boolean[] = []
    for (const time of times) {
      vi.setSystemTime(time)
      const read = await visit(all, cookie)
      expect(read.data, `at ${time / MINUTE} minutes`).toEqual({ user: 'a' })
      renewed.push(!!read.setCookie)
      cookie = read.cookie ?? cookie
    }
    return renewed
  }

  it('keeps the state of a visitor who returns every 23 hours, without a new cookie each time', async () => {
    const renewed = await readAt(14 * DAY, Array.from({ length: 60 }, (_, i) => (i + 1) * 23 * HOUR))
    expect(renewed.filter(Boolean)).toHaveLength(7)
  })

  it('renews once half the lifetime has passed, and not again right after', async () => {
    expect(await readAt(14 * DAY, [7 * DAY, 7 * DAY + MINUTE, 7 * DAY + 2 * MINUTE])).toEqual([false, true, false])
  })

  it('still renews short lifetimes 16 minutes ahead, so they last as long as before', async () => {
    expect(await readAt(20 * MINUTE, [3 * MINUTE, 5 * MINUTE, 24 * MINUTE])).toEqual([false, true, true])
    expect(await readAt(10 * MINUTE, [9 * MINUTE, 18 * MINUTE])).toEqual([true, true])
  })

  it('keeps an active visitor past day 14 on the default options', async () => {
    const renewed = await readAt(0, Array.from({ length: 60 }, (_, i) => (i + 1) * 23 * HOUR), { cookieOptions: undefined })
    expect(renewed.filter(Boolean)).toHaveLength(7)
  })

  it('does not renew when turned off, or past a fixed expires date', async () => {
    expect(await readAt(14 * DAY, [13 * DAY], { autoRefreshSession: false })).toEqual([false])
    expect(await readAt(0, [13 * DAY], { autoRefreshSession: false, cookieOptions: undefined })).toEqual([false])
    expect(await readAt(14 * DAY, [13 * DAY], { cookieOptions: { expires: new Date(14 * DAY) } })).toEqual([false])
  })
})

describe('cookie name binding', () => {
  it('ignores a value copied from another cookie sealed with the same secret', async () => {
    const prefs = await visit({ cookieKey: 'prefs' }, undefined, d => void (d.role = 'admin'))
    expect((await visit({ cookieKey: 'prefs' }, prefs.cookie)).data).toEqual({ role: 'admin' })
    expect((await visit({ cookieKey: 'auth' }, prefs.cookie!.replace('prefs=', 'auth='))).data).toEqual({})
  })

  it('treats the prefix as part of the name', async () => {
    const plain = await visit({}, undefined, d => void (d.role = 'admin'))
    const hostOnly: Options = { cookieOptions: { prefix: 'host', secure: true, path: '/' } }
    expect((await visit(hostOnly, `__Host-${plain.cookie}`)).data).toEqual({})
  })

  it('accepts cookies written before names were recorded, whatever their metadata holds', async () => {
    const old = await seal({ metadata: { name: 'mine' }, data: { user: 'a' } }, SECRET, sealDefaults)
    expect((await visit({}, `state=${old}`)).data).toEqual({ user: 'a' })
  })
})

describe('onUnsealError', () => {
  it('reports why a cookie was rejected, then continues with fresh state', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const messages: string[] = []
    const options: Options = {
      cookieOptions: { maxAge: 60 },
      onUnsealError: (error, c) => void messages.push(`${c.req.path} ${error.message}`),
    }
    const { cookie } = await visit(options, undefined, d => void (d.a = 1))
    await visit(options)
    await visit(options, cookie)
    expect(messages).toEqual([])

    await visit(options, 'state=garbage')
    await visit(options, `${cookie}x`)
    await visit({ ...options, cookieKey: 'other' }, cookie!.replace('state=', 'other='))
    vi.setSystemTime(Date.now() + 3600_000)
    const last = await visit(options, cookie)
    expect(messages).toEqual([
      '/ Incorrect number of sealed components',
      '/ Bad hmac value',
      '/ Sealed for another cookie',
      '/ Expired seal',
    ])
    expect(last.res.status).toBe(200)
    expect(last.data).toEqual({})
  })
})

describe('secret rotation', () => {
  it('reads cookies sealed with an older secret and moves them to the first one', async () => {
    const old = await visit({ secret: OTHER_SECRET }, undefined, d => void (d.user = 'a'))
    const rotated = await visit({ secret: [SECRET, OTHER_SECRET] }, old.cookie)
    expect(rotated.data).toEqual({ user: 'a' })

    // The re-sealed cookie outlives the old secret
    expect((await visit({ secret: () => [SECRET] }, rotated.cookie)).data).toEqual({ user: 'a' })
    // and is not rewritten again
    expect((await visit({ secret: [SECRET, OTHER_SECRET] }, rotated.cookie)).setCookie).toBeNull()
  })

  it('leaves the cookie alone when autoRefreshSession is off', async () => {
    const old = await visit({ secret: OTHER_SECRET }, undefined, d => void (d.user = 'a'))
    const read = await visit({ secret: [SECRET, OTHER_SECRET], autoRefreshSession: false }, old.cookie)
    expect(read.data).toEqual({ user: 'a' })
    expect(read.setCookie).toBeNull()
  })

  it('names the real reason when an older secret opens a cookie meant for another name', async () => {
    const prefs = await visit({ secret: OTHER_SECRET, cookieKey: 'prefs' }, undefined, d => void (d.role = 'admin'))
    const onUnsealError = vi.fn()
    await visit({ secret: [SECRET, OTHER_SECRET], onUnsealError }, prefs.cookie!.replace('prefs=', 'state='))
    expect(onUnsealError.mock.calls[0][0].message).toBe('Sealed for another cookie')
  })

  it.each([[[]], [[SECRET, 'too short']]])('rejects an unusable list of secrets (%#)', async (secret) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await visit({ secret })).res.status).toBe(500)
  })
})

describe('cookie size', () => {
  const small = { text: 'x'.repeat(2700) }
  const large = { text: 'x'.repeat(3000) }

  /** A cookie close to the limit, as 0.2.0 wrote it. Sealing it again adds the cookie name and goes over. */
  async function nearLimit() {
    for (let length = 2850; ; length--) {
      const sealed = await seal({ metadata: {}, data: { text: 'x'.repeat(length) } }, SECRET, sealDefaults)
      if (`state${sealed}`.length <= 4096)
        return `state=${sealed}`
    }
  }

  it('fails the request when a change does not fit, without printing the state', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await visit({}, undefined, d => Object.assign(d, small))).cookie!.length).toBeLessThanOrEqual(4096)

    const { res, setCookie } = await visit({}, undefined, d => Object.assign(d, large))
    expect(res.status).toBe(500)
    expect(setCookie).toBeNull()
    expect(error.mock.calls[0][0].message).toMatch(/"state" is over 4096 bytes/)
    expect(error.mock.calls[0][0].message).not.toContain('xxx')
  })

  it('does not fail a page view, and keeps the cookie it cannot renew', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fresh = await visit({ initData: () => large })
    expect(fresh.res.status).toBe(200)
    expect(fresh.setCookie).toBeNull()

    const app = new Hono().use(createCookieState({ key: 'state', secret: SECRET })).get('/', c => c.text('ok'))
    const headers = { cookie: await nearLimit() }
    for (let i = 0; i < 2; i++) {
      const res = await app.request('/', { headers })
      expect(res.status).toBe(200)
      expect(res.headers.has('set-cookie')).toBe(false)
    }
    expect(warn).toHaveBeenCalledOnce()
  })

  it('stops a stream and drops its headers when the change made before it does not fit', async () => {
    const cancel = vi.fn()
    const app = new Hono()
      .use(createCookieState<Data, 'state'>({ key: 'state', secret: SECRET }))
      .get('/', (c) => {
        Object.assign(c.var.state.data, large)
        return c.body(new ReadableStream({ cancel }), 200, { 'Content-Length': '2', 'Content-Encoding': 'gzip', 'Cache-Control': 'public, max-age=60', 'X-Other': 'kept' })
      })
      .onError((_, c) => c.text('failed', 500))
    const res = await app.request('/')
    expect(await res.text()).toBe('failed')
    expect(cancel).toHaveBeenCalledOnce()
    expect(Object.fromEntries(res.headers)).toEqual({ 'content-type': expect.stringContaining('text/plain'), 'x-other': 'kept' })
  })

  it.each([
    ['a fetched response', () => fetch('data:text/plain,ok')],
    ['a redirect', () => Response.redirect('https://example.com/next')],
  ])('reports the size when the handler returns %s, whose headers cannot be changed', async (_, respond) => {
    const onError = vi.fn((_: Error, c: Context) => c.text('failed', 500))
    const app = new Hono()
      .use(createCookieState<Data, 'state'>({ key: 'state', secret: SECRET }))
      .get('/', (c) => {
        Object.assign(c.var.state.data, large)
        return respond()
      })
      .onError(onError)
    const res = await app.request('/')
    expect(onError).toHaveBeenCalledOnce()
    expect(onError.mock.calls[0][0].message).toMatch(/"state" is over 4096 bytes/)
    expect([res.status, await res.text(), res.headers.get('location')]).toEqual([500, 'failed', null])
  })

  it('drops headers about the abandoned body, but keeps those of other middleware', async () => {
    const app = new Hono()
      .use(cors({ origin: 'https://example.com' }), secureHeaders({ contentSecurityPolicy: { defaultSrc: ['\'self\''] } }))
      .use(createCookieState<Data, 'state'>({ key: 'state', secret: SECRET }))
      .get('/', (c) => {
        Object.assign(c.var.state.data, large)
        c.header('ETag', '"1"')
        c.header('Set-Cookie', 'a=1', { append: true })
        c.header('Set-Cookie', 'b=2', { append: true })
        return c.body('%PDF', 200, {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'attachment',
          'Content-Language': 'en',
          'Last-Modified': 'Thu, 01 Jan 1970 00:00:00 GMT',
          'Location': '/next',
          'Expires': 'Thu, 01 Jan 2099 00:00:00 GMT',
          'CDN-Cache-Control': 'max-age=60',
        })
      })
      .onError((_, c) => c.text('failed', 500))
    const { headers } = await app.request('/', { headers: { origin: 'https://example.com' } })
    for (const name of ['etag', 'content-disposition', 'content-language', 'last-modified', 'location', 'expires', 'cdn-cache-control'])
      expect(headers.has(name), name).toBe(false)
    expect(headers.get('content-type')).toContain('text/plain')
    expect(headers.get('access-control-allow-origin')).toBe('https://example.com')
    expect(headers.get('content-security-policy')).toBe('default-src \'self\'')
    expect(headers.get('x-frame-options')).toBe('SAMEORIGIN')
    expect(headers.getSetCookie()).toEqual(['a=1', 'b=2'])
  })

  it('keeps the error of a handler that already failed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const onError = vi.fn((_: Error, c: Context) => c.text('refused', 400))
    const app = new Hono()
      .use(createCookieState<Data, 'state'>({ key: 'state', secret: SECRET }))
      .get('/', (c) => {
        Object.assign(c.var.state.data, large)
        throw new Error('refused')
      })
      .onError(onError)
    expect((await app.request('/')).status).toBe(400)
    expect(onError).toHaveBeenCalledOnce()
  })
})

describe('default cookie options', () => {
  const change = (data: Data) => void (data.user = 'a')
  const attributes = async (cookieOptions?: Options['cookieOptions']) =>
    (await visit({ cookieOptions }, undefined, change)).setCookie!.split('; ').slice(1).sort()

  it('sets safe attributes that can be overridden one by one', async () => {
    expect(await attributes()).toEqual(['HttpOnly', 'Path=/', 'SameSite=Lax', 'Secure'])
    expect(await attributes({ sameSite: undefined, secure: undefined })).toEqual(['HttpOnly', 'Path=/', 'SameSite=Lax', 'Secure'])
    expect(await attributes({ maxAge: 60, sameSite: 'None' })).toEqual(['HttpOnly', 'Max-Age=60', 'Path=/', 'SameSite=None', 'Secure'])
    expect(await attributes({ httpOnly: false, secure: false, sameSite: 'Strict', path: '/app' })).toEqual(['Path=/app', 'SameSite=Strict'])
  })

  it('sends no cookie until state changes', async () => {
    expect((await visit({ initData: () => ({ id: 1 }) })).setCookie).toBeNull()
    const written = await visit({ initData: () => ({ id: 1 }) }, undefined, change)
    expect((await visit({}, written.cookie)).data).toEqual({ id: 1, user: 'a' })
  })

  it('stops accepting a copied cookie after 14 days', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const { cookie } = await visit({}, undefined, change)
    vi.setSystemTime(Date.now() + 13 * 24 * 3600_000)
    expect((await visit({}, cookie)).data).toEqual({ user: 'a' })
    vi.setSystemTime(Date.now() + 2 * 24 * 3600_000)
    expect((await visit({}, cookie)).data).toEqual({})
  })

  it.each([
    ['by default', {}],
    ['with autoRefreshSession off', { autoRefreshSession: false }],
    ['with a fixed expires date', { cookieOptions: { expires: new Date(Date.now() + 3600_000) } }],
  ] as [string, Options][])('replaces a 0.2.x cookie that never expires, %s', async (_, options) => {
    const old = `state=${await seal({ metadata: {}, data: { user: 'a' } }, SECRET, sealDefaults)}`
    const first = await visit(options, old)
    expect(first.data).toEqual({ user: 'a' })
    expect(first.cookie!.split('*')[5]).toMatch(/^\d+$/)
    expect((await visit(options, first.cookie)).setCookie).toBeNull()
  })
})

describe('secure cookies over plain HTTP', () => {
  const change = (data: Data) => void (data.user = 'a')
  const page = { 'upgrade-insecure-requests': '1' }

  it.each([
    ['a page', { url: 'http://192.168.1.5:3000/', headers: page }],
    ['a form post or script', { url: 'http://nas.lan/', headers: { origin: 'http://nas.lan' } }],
    ['a proxy that reports HTTP', { url: 'http://app:3000/', headers: { ...page, 'x-forwarded-proto': 'http' } }],
  ])('warns once for %s, without request data', async (_, request) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const app = new Hono()
      .use(createCookieState<Data, 'state'>({ key: 'state', secret: SECRET }))
      .get('/*', (c) => {
        change(c.var.state.data)
        return c.text('ok')
      })
    await app.request(`${request.url}private?token=1`, request)
    await app.request(request.url, request)
    expect(warn).toHaveBeenCalledOnce()
    expect(warn.mock.calls[0][0]).toContain('Cookie "state" is Secure')
    expect(warn.mock.calls[0][0]).not.toMatch(/private|token|192|nas|app/)
  })

  it.each([
    ['HTTPS', { url: 'https://example.com/', headers: page }],
    ['localhost', { url: 'http://localhost:3000/', headers: page }],
    ['a localhost subdomain', { url: 'http://app.localhost/', headers: page }],
    ['127.0.0.1', { url: 'http://127.0.0.1/', headers: page }],
    ['[::1]', { url: 'http://[::1]:3000/', headers: page }],
    ['a proxy that reports HTTPS', { url: 'http://app:3000/', headers: { ...page, 'x-forwarded-proto': 'https' } }],
    ['a proxy using Forwarded', { url: 'http://app:3000/', headers: { ...page, forwarded: 'for=1.2.3.4;proto=https' } }],
    ['a proxy that reports nothing', { url: 'http://app:3000/', headers: { ...page, 'sec-fetch-mode': 'navigate' } }],
    ['a client that is not a browser', { url: 'http://app:3000/' }],
  ])('does not warn for %s', async (_, request) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect((await visit({}, undefined, change, request)).setCookie).toContain('Secure')
    expect(warn).not.toHaveBeenCalled()
  })

  it('does not warn when secure is off, or when nothing is written', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const request = { url: 'http://nas.lan/', headers: page }
    await visit({ cookieOptions: { secure: false } }, undefined, change, request)
    await visit({}, undefined, undefined, request)
    expect(warn).not.toHaveBeenCalled()
  })
})
