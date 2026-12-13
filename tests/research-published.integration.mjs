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
    summary: 'Synthetic ' + name + '-' + tag, url: 'https://example.invalid/' + name + '/' + tag, _status: status,
  })
  const publicWork = { ...work('public', 'published'), year: '2024', venue: 'Fixture Journal' }
  const draftWork = work('draft', 'draft')
  const publicDirection = 'Public-direction-' + tag
  const draftDirection = 'Draft-direction-' + tag
  async function page(path, token) {
    const response = await request(path, token)
    assert.equal(response.status, 200, path)
    return response.text()
  }

  function recentRows(html) {
    const section = html.match(/<section\b[^>]*\bid="recent-papers"[^>]*>([\s\S]*?)<\/section>/)?.[1]
    assert.ok(section?.includes('研究近作'), 'Expected the rendered recent works section')
    return [...section.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map(match => match[1])
  }

  await t.test('空库首页保留研究近作标题，目录为空', async () => {
    assert.deepEqual(recentRows(await page('/')), [])
    const catalog = await json(paths.works)
    assert.equal(catalog.totalDocs, 0, 'Use an empty disposable research catalog')
    const empty = await page('/about')
    assert.doesNotMatch(empty, /<tbody>/)
    assert.match(empty, /暂无已发布论文。/)
    assert.match(empty, /<label for="rs-query">检索论文<\/label>/)
  })

  await t.test('首页图文共用一个回放入口，独立页提供完整回放和返回首页链接', async () => {
    const markup = async path => (await page(path)).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
    const panel = /<figure\b[^>]*\sdata-fitness-lab=""[^>]*>([\s\S]*?)<\/figure>/
    const home = await markup('/')
    const entries = [...home.matchAll(/<a\b[^>]*\shref="\/evolution"[^>]*>([\s\S]*?)<\/a>/g)]
    assert.equal(entries.length, 1)
    assert.match(entries[0][1], /<img\b/)
    assert.match(entries[0][0], /^<a\b[^>]*aria-label="哪条路径会先找到更好的解？观看完整回放"/)
    assert.match(entries[0][1], /<span class="fitness-caption">哪条路径会先找到更好的解？<\/span>/)
    assert.doesNotMatch(entries[0][1], /观看完整回放|→/)
    assert.doesNotMatch(home, panel)

    const replay = await markup('/evolution')
    const controls = replay.match(panel)?.[1]
    assert.ok(controls, 'Expected the replay panel on /evolution')
    assert.match(controls, /<button\b[^>]*\sdata-play=""/)
    assert.match(controls, /<input\b[^>]*\sdata-scrub=""/)
    const links = [...replay.matchAll(/<a\b[^>]*\shref="\/"[^>]*>([\s\S]*?)<\/a>/g)]
    assert.ok(links.some(([, label]) => label.includes('返回首页')), 'Missing return link on /evolution')
  })

  await t.test('缺少原文链接的成果不能发布到公开列表', async () => {
    const response = await request(paths.works, admin, 'POST', { ...publicWork, url: '' })
    assert.equal(response.status, 400)
    assert.deepEqual(recentRows(await page('/')), [])
  })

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

  await t.test('仅一篇公开成果时只显示一行，保留来源和方向', async () => {
    const rows = recentRows(await page('/'))
    assert.equal(rows.length, 1)
    for (const value of [publicWork.shortTitle, publicWork.venue, publicWork.year, publicDirection]) {
      assert.ok(rows[0].includes(value), 'Missing from the recent work: ' + value)
    }
    assert.ok(rows[0].includes('href="' + publicWork.url + '"'))
  })

  const second = { ...work('second', 'published'), year: '2024' }
  const fourth = { ...work('fourth', 'published'), year: '2024' }
  const newest = { ...work('newest', 'published'), year: '2026' }
  for (const entry of [second, fourth, newest]) {
    await json(paths.works, admin, 'POST', entry)
  }

  await t.test('访客和成员看到最新三篇、同年稳定排序及完整团队目录', async () => {
    for (const token of [null, member]) {
      const home = await page('/', token)
      const about = await page('/about', token)
      const recent = recentRows(home)
      const expected = [newest, publicWork, second]
      assert.equal(recent.length, expected.length)
      for (const [index, entry] of expected.entries()) {
        assert.ok(recent[index].includes(entry.shortTitle))
        assert.ok(recent[index].includes('href="' + entry.url + '"'))
      }
      assert.ok(!recent[0].includes(publicDirection), 'Unassociated work acquired a topic')
      assert.doesNotMatch(home, /<table\b[^>]*class="rs-paper-table"/)
      assert.doesNotMatch(home, /id="rs-query"/)
      assert.match(about, /<input\b[^>]*id="rs-query"/)
      const body = about.match(/<table\b[^>]*class="rs-paper-table"[^>]*>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/)?.[1]
      assert.ok(body, 'Expected a server-rendered team catalog')
      const rows = [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map(match => match[1])
      assert.equal(rows.length, 4)
      for (const [index, entry] of [...expected, fourth].entries()) {
        assert.ok(rows[index].includes(entry.title) && rows[index].includes('href="' + entry.url + '"'))
        assert.ok(rows[index].includes(entry.summary))
        assert.doesNotMatch(rows[index], /target="_blank"|复制 DOI/)
      }
      assert.ok(rows[1].includes(publicDirection))
      for (const [path, html] of [['/', home], ['/about', about]]) {
        for (const value of [draftWork.title, draftWork.shortTitle, draftWork.summary, draftWork.url, draftDirection]) {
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
    assert.doesNotMatch(html, /id="rs-query"|复制 DOI/)
    const edit = await request(paths.works + '/' + draft.doc.id, editor, 'PATCH', { _status: 'published' })
    assert.ok([401, 403].includes(edit.status), 'Editor must not publish: ' + edit.status)
  })
})
