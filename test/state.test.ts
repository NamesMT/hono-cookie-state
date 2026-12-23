import type { CreateCookieStateParams } from '#src/index.js'
import { Hono } from 'hono'
import { describe, expect, it } from 'vitest'
import { createCookieState } from '#src/index.js'

const SECRET = 'a-very-long-secret-string-for-cookie-state-testing-1234567890'

type Data = Record<string, any>
type Options = Partial<Omit<CreateCookieStateParams<Data>, 'key'>>

/** Sends one request through a fresh app; `act` stands in for the route handler. */
async function visit(options: Options, cookie?: string, act: (data: Data) => void = () => {}) {
  let data: Data = {}
  const app = new Hono()
    .use(createCookieState<Data, 'state'>({ key: 'state', secret: SECRET, ...options }))
    .get('/', (c) => {
      act(c.var.state.data)
      data = structuredClone(c.var.state.data)
      return c.text('ok')
    })
  const res = await app.request('/', { headers: cookie ? { cookie } : {} })
  const setCookie = res.headers.get('set-cookie')
  return { res, data, setCookie, cookie: setCookie?.split(';')[0] }
}

describe('cookie prefix', () => {
  it.each([['host', '__Host-state='], ['secure', '__Secure-state=']] as const)('reads back the cookie it wrote with prefix %s', async (prefix, name) => {
    const options: Options = { cookieOptions: { prefix, secure: true, path: '/' } }
    const first = await visit(options, undefined, d => void (d.count = 1))
    expect(first.cookie?.startsWith(name)).toBe(true)
    const second = await visit(options, first.cookie)
    expect(second.data).toEqual({ count: 1 })
  })
})
