import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const base = process.env.GUIDES_TEST_BASE_URL
const adminEmail = process.env.GUIDES_ADMIN_EMAIL
const adminPassword = process.env.GUIDES_ADMIN_PASSWORD

// Run against a disposable instance. The test leaves its users and records for inspection.
test('指南草稿、发布、成员搜索、私有下载和撤回', async (t) => {
  assert.ok(base && adminEmail && adminPassword, '请配置专用测试站点和管理员，见 README。')
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(base).hostname), '验收仅连接本机测试站点')
  const label = randomUUID().slice(0, 8)
  const title = '第一次组会怎么准备 · ' + label
  const keyword = '种群规模' + label
  const body = await readFile(new URL('../examples/first-meeting/guide.md', import.meta.url), 'utf8')
  const pdf = await readFile(new URL('../examples/first-meeting/meeting-notes.pdf', import.meta.url))
  const password = randomUUID()

  function request(path, cookie, method = 'GET', data) {
    const headers = cookie ? { Cookie: cookie } : {}
    let body = data
    if (data !== undefined && !(data instanceof FormData)) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(data)
    }
    return fetch(new URL(path, base), { method, headers, body, redirect: 'manual' })
  }

  async function successful(response) {
    assert.ok(response.ok, response.status + ' ' + response.url + (response.ok ? '' : ' ' + await response.text()))
    return response.json()
  }

  async function login(email, password) {
    const response = await request('/api/users/login', null, 'POST', { email, password })
    await successful(response)
    const cookie = response.headers.getSetCookie().find(value => value.startsWith('payload-token='))
    assert.ok(cookie, '登录应返回本站会话 cookie')
    return cookie.split(';')[0]
  }

  async function blocked(response) {
    assert.ok([401, 403, 404].includes(response.status), '受限资源返回 ' + response.status + ' ' + response.url)
  }

  const admin = await login(adminEmail, adminPassword)
  const roles = {}
  for (const role of ['editor', 'member']) {
    const email = role + '-' + label + '@example.invalid'
    await successful(await request('/api/users', admin, 'POST', { email, password, role }))
    roles[role] = await login(email, password)
  }
  const {editor, member} = roles
  const form = new FormData()
  form.set('_payload', '{}')
  form.set('file', new Blob([pdf], { type: 'application/pdf' }), 'meeting-notes.pdf')
  const {doc: file} = await successful(await request('/api/media', editor, 'POST', form))
  const filePath = '/api/media/file/' + encodeURIComponent(file.filename)
  const {doc: guide} = await successful(await request('/api/guides?draft=true', editor, 'POST', {
    title, body: body + '\n\n' + keyword, attachment: file.id, visibility: 'internal', _status: 'draft',
  }))
  const record = '/api/guides/' + guide.id
  const search = '/guides?q=' + encodeURIComponent(keyword)
  const found = async (cookie) => {
    const response = await request(search, cookie)
    assert.equal(response.status, 200)
    return (await response.text()).includes(title)
  }

  await t.test('草稿仅供编辑，成员与访客无法读取正文或原件', async () => {
    assert.equal(guide._status, 'draft')
    for (const cookie of [member, null]) {
      assert.equal(await found(cookie), false)
      await blocked(await request(record, cookie))
      await blocked(await request(filePath, cookie))
    }
    await blocked(await request(record, editor, 'PATCH', { _status: 'published' }))
    await blocked(await request(record, member, 'PATCH', { title }))
  })

  await t.test('管理员发布后，只有成员能搜到中文正文并打开同一份 PDF', async () => {
    const {doc} = await successful(await request(record, admin, 'PATCH', { _status: 'published' }))
    assert.equal(doc._status, 'published')
    assert.equal(await found(member), true)
    assert.equal(await found(null), false)
    const detail = await request('/guides/' + guide.id, member)
    assert.equal(detail.status, 200)
    assert.ok((await detail.text()).includes(filePath))
    const download = await request(filePath, member)
    assert.equal(download.status, 200)
    assert.match(download.headers.get('cache-control'), /no-store/)
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), pdf)
    await blocked(await request(record, null))
    await blocked(await request(filePath, null))
  })

  await t.test('编辑保存修订草稿时，读者仍读取已发布正文', async () => {
    const nextTitle = '修订草稿 · ' + label
    await successful(await request(record + '?draft=true', editor, 'PATCH', { title: nextTitle, _status: 'draft' }))
    assert.equal((await successful(await request(record, member))).title, title)
    const draft = await request(record + '?draft=true', member)
    if (draft.ok) assert.equal((await draft.json()).title, title)
    else await blocked(draft)
  })

  await t.test('公开后访客可见，转为组内后原访客下载链接失效', async () => {
    await successful(await request(record, admin, 'PATCH', {
      title, body: body + '\n\n' + keyword, visibility: 'public', _status: 'published',
    }))
    assert.equal(await found(null), true)
    const download = await request(filePath, null)
    assert.equal(download.status, 200)
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), pdf)
    await successful(await request(record, admin, 'PATCH', { visibility: 'internal', _status: 'published' }))
    assert.equal(await found(null), false)
    await blocked(await request(filePath, null))
    assert.equal(await found(member), true)
  })

  await t.test('撤回后，搜索结果、正文和原来的下载地址同步失效', async () => {
    const {doc} = await successful(await request(record, admin, 'PATCH', { _status: 'draft' }))
    assert.equal(doc._status, 'draft')
    assert.equal(await found(member), false)
    await blocked(await request(record, member))
    await blocked(await request(filePath, member))
    await blocked(await request('/api/media/' + file.id, member))
    const oldPage = await request('/guides/' + guide.id, member)
    assert.ok(!(await oldPage.text()).includes(filePath), '已撤回的页面应停止呈现附件')
  })
})
