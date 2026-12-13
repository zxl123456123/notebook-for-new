import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

export const app = new URL(process.env.GUIDES_TEST_BASE_URL)
const db = new URL(process.env.DATABASE_URL)
assert.equal(process.env.NOTEBOOK_TEST_INSTANCE, 'disposable')
assert.equal(app.protocol, 'http:')
assert.equal(db.protocol, 'postgresql:')
for (const url of [app, db]) {
  assert.equal(url.hostname, '127.0.0.1')
  assert.ok(url.port && !url.search && !url.hash)
}
assert.match(db.pathname, /^\/notebook_ci_[a-z0-9_]+$/)
assert.match(process.env.GUIDES_ADMIN_EMAIL, /@example\.invalid$/)

export async function request(path, token, data, headers = {}) {
  const url = new URL(path, app)
  assert.equal(url.origin, app.origin)
  const json = data && !(data instanceof FormData)
  return fetch(url, {
    redirect: 'manual', method: data === undefined ? 'GET' : 'POST',
    headers: {
      Origin: app.origin, ...(json && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: 'JWT ' + token }), ...headers,
    },
    body: json ? JSON.stringify(data) : data,
  })
}

export async function api(path, token, data) {
  const response = await request(path, token, data)
  assert.ok(response.ok, path + ' ' + response.status)
  return response.json()
}

export async function fixture(t) {
  const pool = new pg.Pool({ connectionString: db.href })
  t.after(() => pool.end())
  const { token: admin } = await api('/api/users/login', null, {
    email: process.env.GUIDES_ADMIN_EMAIL, password: process.env.GUIDES_ADMIN_PASSWORD,
  })
  const credentials = { email: randomUUID() + '@example.invalid', password: randomUUID() }
  const { doc: { id } } = await api('/api/users', admin, { ...credentials, role: 'member' })
  const { token } = await api('/api/users/login', null, credentials)
  const query = async (sql, values) => (await pool.query(sql, values)).rows
  assert.equal((await query('SELECT id FROM users WHERE email=$1', [credentials.email]))[0]?.id, id)
  return { admin, credentials, id, token, query, pool }
}

export async function form(path, token) {
  const response = await request(path, token)
  assert.equal(response.status, 200)
  const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  const data = new FormData()
  for (const [, name, value] of html.matchAll(/<input type="hidden" name="(\$ACTION[^"]*)"(?: value="([^"]*)")?/g)) {
    data.append(name, (value ?? '').replaceAll('&quot;', '"').replaceAll('&amp;', '&'))
  }
  assert.ok([...data.keys()].length)
  return data
}
