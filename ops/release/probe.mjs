import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const app = new URL(process.env.GUIDES_TEST_BASE_URL)
const proxy = new URL(process.env.NOTEBOOK_PROXY_URL)
for (const base of [app, proxy]) {
  assert.equal(base.protocol, 'http:')
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))
  assert.ok(base.port)
}
assert.notEqual(app.port, proxy.port)
assert.equal(process.env.NOTEBOOK_TEST_INSTANCE, 'disposable')
assert.match(process.env.GUIDES_ADMIN_EMAIL || '', /@example\.invalid$/)
assert.ok(process.env.GUIDES_ADMIN_PASSWORD)
const label = randomUUID()
const pdf = await readFile(new URL('../../examples/first-meeting/meeting-notes.pdf', import.meta.url))

async function request(base, path, { method = 'GET', token, data } = {}) {
  const headers = {}
  if (token) headers.Authorization = 'JWT ' + token
  let body = data
  if (data && !(data instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(data)
  }
  return fetch(new URL(path, base), { method, headers, body, redirect: 'manual' })
}
async function checked(base, path, options, statuses) {
  const response = await request(base, path, options)
  console.log(base === app ? 'app' : 'proxy', options?.method || 'GET', path, response.status)
  assert.ok(statuses.includes(response.status), 'Expected ' + statuses.join('/') + ', received ' + response.status)
  return response
}
async function api(path, options, statuses = [200, 201]) {
  return (await checked(app, path, options, statuses)).json()
}
async function login(email, password) {
  const { token } = await api('/api/users/login', { method: 'POST', data: { email, password } })
  assert.ok(token)
  return token
}
function fileData(bytes, name) {
  const form = new FormData()
  form.set('_payload', JSON.stringify({}))
  form.set('file', new Blob([bytes], { type: 'application/pdf' }), name)
  return form
}
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const admin = await login(process.env.GUIDES_ADMIN_EMAIL, process.env.GUIDES_ADMIN_PASSWORD)
async function account(role) {
  const email = role + '-' + label + '@example.invalid'
  const password = randomUUID()
  await api('/api/users', { method: 'POST', token: admin, data: { email, password, role } })
  return login(email, password)
}
const editor = await account('editor')
const member = await account('member')
for (const path of ['/', '/guides']) await checked(proxy, path, {}, [200])
for (const path of ['/admin', '/login', '/research-preview/1', '/library/new', '/library/1/edit', '/api/resources/file/example.pdf']) {
  await checked(proxy, path, {}, [403])
}

// Extra PDF whitespace after the trailer dictionary preserves xref offsets and the EOF marker.
function paddedPDF(extraBytes) {
  const offset = pdf.lastIndexOf('startxref')
  assert.ok(offset > 0)
  return Buffer.concat([pdf.subarray(0, offset), Buffer.alloc(extraBytes, 32), pdf.subarray(offset)])
}
const large = paddedPDF(1024 * 1024)
const filename = label + '.pdf'
const { doc: media } = await api('/api/media', { method: 'POST', token: editor, data: fileData(large, filename) })
assert.equal(media.filesize, large.length)
const title = '代理验收 ' + label
const { doc: guide } = await api('/api/guides?draft=true', {
  method: 'POST', token: editor,
  data: { title, body: '隔离演练', attachment: media.id, visibility: 'public', _status: 'draft' },
})
const record = '/api/guides/' + guide.id
const file = '/api/media/file/' + encodeURIComponent(media.filename)
await checked(proxy, file, { token: admin }, [401, 403, 404])
const publish = { method: 'PATCH', token: admin, data: { _status: 'published' } }
await checked(proxy, record, publish, [403])
assert.equal((await api(record + '?draft=true', { token: admin }))._status, 'draft')
assert.equal((await api(record, publish)).doc._status, 'published')
for (const [base, token] of [[app, member], [proxy, undefined]]) {
  const downloaded = await checked(base, file, { token }, [200])
  const hash = digest(Buffer.from(await downloaded.arrayBuffer()))
  assert.equal(hash, digest(large))
  console.log('Published PDF SHA-256', hash)
}
const revoke = { method: 'PATCH', token: admin, data: { _status: 'draft' } }
assert.equal((await api(record, revoke)).doc._status, 'draft')
await checked(proxy, file, {}, [401, 403, 404])
await checked(app, file, { token: member }, [401, 403, 404])
const tooLarge = paddedPDF(20 * 1024 * 1024)
const refused = await checked(app, '/api/media', {
  method: 'POST', token: editor, data: fileData(tooLarge, 'large-' + filename),
}, [400, 413])
assert.match(await refused.text(), /size|limit|large|大小|20\s*(MiB|MB)|超出|超过/i)
console.log('Fixture', JSON.stringify({ guide: guide.id, attachment: media.id, finalStatus: 'draft' }))
