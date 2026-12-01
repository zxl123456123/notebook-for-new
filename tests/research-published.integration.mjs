import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'

test('发布模式的论文目录、可见范围与编辑预览', { timeout: 120_000 }, async (t) => {
  const base = new URL(process.env.GUIDES_TEST_BASE_URL)
  assert.ok(base.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(base.hostname))
  assert.equal(process.env.RESEARCH_SHOWCASE_MODE, 'published')
  assert.match(process.env.GUIDES_ADMIN_EMAIL || '', /^ci-[a-f0-9-]{36}@example\.invalid$/, 'Use ops/ci/check.sh with a disposable administrator')
  const tag = randomUUID()
  const paths = { works: '/api/research-works', directions: '/api/research-directions' }

  function request(path, token, method = 'GET', data) {
    const headers = token ? { Authorization: 'JWT ' + token } : {}
    if (data !== undefined) headers['Content-Type'] = 'application/json'
    return fetch(new URL(path, base), {
      method, headers, body: JSON.stringify(data), redirect: 'manual', signal: AbortSignal.timeout(15_000),
    })
  }

  async function json(path, token, method, data) {
    const response = await request(path, token, method, data)
    assert.ok(response.ok, method + ' ' + path + ': HTTP ' + response.status)
    return response.json()
  }

  async function login(email, password) {
    const { token } = await json('/api/users/login', null, 'POST', { email, password })
    assert.ok(token, 'Expected a session token')
    return token
  }

  const admin = await login(process.env.GUIDES_ADMIN_EMAIL, process.env.GUIDES_ADMIN_PASSWORD)
  async function account(role) {
    const email = role + '-' + tag + '@example.invalid'
    const password = randomUUID()
    await json('/api/users', admin, 'POST', { email, password, role })
    return login(email, password)
  }
  const editor = await account('editor')
  const member = await account('member')
  const work = (name, status) => ({
    title: 'Formal-' + name + '-' + tag, shortTitle: 'Short-' + name + '-' + tag,
    summary: 'Synthetic ' + name, url: 'https://example.invalid/' + name + '/' + tag, _status: status,
  })
  const publicWork = work('public', 'published')
  const draftWork = work('draft', 'draft')
  const publicDirection = 'Public-direction-' + tag
  const draftDirection = 'Draft-direction-' + tag
  const published = await json(paths.works, admin, 'POST', publicWork)
  const draft = await json(paths.works + '?draft=true', editor, 'POST', draftWork)
  assert.equal(published.doc._status, 'published')
  assert.equal(draft.doc._status, 'draft')
  await json(paths.directions, admin, 'POST', {
    title: publicDirection, summary: 'Synthetic direction', entries: [{ work: published.doc.id }], _status: 'published',
  })
  const preview = await json(paths.directions + '?draft=true', editor, 'POST', {
    title: draftDirection, summary: 'Preview fixture', entries: [{ work: draft.doc.id }], _status: 'draft',
  })
  const previewPath = '/research-preview/' + preview.doc.id

  await t.test('访客与成员的两处目录只展示公开成果', async () => {
    for (const token of [null, member]) {
      for (const [path, title] of [['/', publicWork.shortTitle], ['/about', publicWork.title]]) {
        const response = await request(path, token)
        assert.equal(response.status, 200)
        const html = await response.text()
        const table = html.match(/<table\b[^>]*class="rs-paper-table"[^>]*>([\s\S]*?)<\/table>/)?.[1]
        assert.ok(table?.includes(title) && table.includes(publicDirection) && table.includes(publicWork.url))
        for (const value of [draftWork.title, draftWork.shortTitle, draftWork.url, draftDirection]) {
          assert.ok(!html.includes(value), 'Draft content in ' + path)
        }
      }
      const collection = await json(paths.works + '?draft=true', token)
      assert.ok(collection.docs.some(doc => doc.id === published.doc.id))
      assert.ok(!collection.docs.some(doc => doc.id === draft.doc.id))
      const denied = await request(previewPath, token)
      assert.equal(denied.status, 404)
      assert.ok(!(await denied.text()).includes(draftDirection))
    }
  })

  await t.test('编辑看得到所选草稿方向，草稿原文链接保持隐藏', async () => {
    const response = await request(previewPath, editor)
    assert.equal(response.status, 200)
    const html = await response.text()
    const previewNote = html.match(/<p class="rs-preview-note">([\s\S]*?)<\/p>/)?.[1]
    assert.ok(previewNote?.includes(draftDirection))
    const rows = html.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1]
    assert.ok(rows?.includes(draftWork.shortTitle) && rows.includes('待发布'))
    assert.ok(!rows.includes('<a ') && !html.includes(draftWork.url))
    const edit = await request(paths.works + '/' + draft.doc.id, editor, 'PATCH', { _status: 'published' })
    assert.ok([401, 403].includes(edit.status), 'Editor must not publish: ' + edit.status)
  })
})
