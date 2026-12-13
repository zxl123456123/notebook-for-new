import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('共享馆藏的收录、阅读、修改与可见范围', async (t) => {
  const base = new URL(process.env.GUIDES_TEST_BASE_URL)
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))
  const suffix = randomUUID()
  const marker = '写作检索' + suffix.slice(0, 8)
  const root = '/api/resources'
  const topics = '/api/library-topics'

  await t.test('浅色和深色的无脚本表单会把读者带回已筛选的站内资料', async () => {
    const form = (theme, origin, referer) => fetch(new URL('/appearance', base), {
      method: 'POST', redirect: 'manual', body: new URLSearchParams({ theme }),
      headers: { ...(origin && { Origin: origin }), ...(referer && { Referer: referer }) },
    })
    const resource = new URL('/library?topic=2&resource=1', base)
    for (const theme of ['light', 'dark']) {
      const response = await form(theme, base.origin, resource.href)
      assert.equal(response.status, 303)
      assert.equal(new URL(response.headers.get('location'), base).href, resource.href)
      assert.match(response.headers.get('set-cookie') || '', new RegExp('^reading-theme=' + theme + '(?:;|$)'))
    }
    for (const origin of [undefined, 'https://other.example.invalid']) {
      const response = await form('light', origin, resource.href)
      assert.equal(response.status, 403)
      assert.equal(response.headers.has('set-cookie'), false)
    }
    const invalid = await form('other', base.origin, resource.href)
    assert.equal(invalid.status, 400)
    assert.equal(invalid.headers.has('set-cookie'), false)
    for (const referer of [undefined, 'https://other.example.invalid/a', base.origin + '//other.example.invalid']) {
      const response = await form('light', base.origin, referer)
      assert.equal(response.status, 303)
      assert.equal(new URL(response.headers.get('location'), base).href, new URL('/', base).href)
    }
  })

  await t.test('全站首屏根据合法偏好选择明暗，两栏目共用页头开关', async () => {
    for (const [path, status] of [['/', 200], ['/about', 200], ['/library', 200], ['/guides', 200], ['/missing-theme-page', 404]]) {
      for (const [cookie, theme] of [['reading-theme=light', 'light'], ['reading-theme=invalid', 'dark'], ['', 'dark']]) {
        const response = await fetch(new URL(path, base), { headers: cookie ? { Cookie: cookie } : {} })
        assert.equal(response.status, status, path)
        const html = await response.text()
        assert.equal(html.match(/<html\b[^>]*\bdata-reading-theme="([^"]+)"/)?.[1], theme, path)
        assert.equal((html.match(/<button\b[^>]*\bdata-theme-switch=/g) || []).length, 1, path)
      }
    }
  })

  function request(path, token, method = 'GET', input) {
    const headers = token ? { Authorization: 'JWT ' + token } : {}
    const upload = input instanceof FormData
    if (input && !upload) headers['Content-Type'] = 'application/json'
    return fetch(new URL(path, base), {
      method, headers, body: upload ? input : JSON.stringify(input),
    })
  }

  async function json(path, token, method, input) {
    const result = await request(path, token, method, input)
    assert.ok(result.ok, result.status + ' ' + path + (result.ok ? '' : ' ' + await result.text()))
    return result.json()
  }

  function denied(result) {
    assert.ok([401, 403, 404].includes(result.status), result.status + ' ' + result.url)
  }

  function invalid(result) {
    assert.ok([400, 422].includes(result.status), result.status + ' ' + result.url)
  }

  const adminCredentials = { email: process.env.GUIDES_ADMIN_EMAIL, password: process.env.GUIDES_ADMIN_PASSWORD }
  const { token: admin } = await json('/api/users/login', null, 'POST', adminCredentials)
  async function account(name, role) {
    const login = { email: name + '-' + suffix + '@example.invalid', password: randomUUID() }
    await json('/api/users', admin, 'POST', { ...login, role })
    return (await json('/api/users/login', null, 'POST', login)).token
  }
  const author = await account('author', 'member')
  const reader = await account('reader', 'member')
  const editor = await account('editor', 'editor')

  function postView(id, { token, origin = base.origin } = {}) {
    const headers = {}
    if (origin !== null) headers.Origin = origin
    if (token) headers.Authorization = 'JWT ' + token
    return fetch(new URL('/api/resource-views/' + id, base), { method: 'POST', headers })
  }

  await t.test('自动预览和 GET 不计数；并发记录公开资料时保留更新时间和列表顺序', async () => {
    const title = '浏览计数 ' + suffix
    const note = { kind: 'note', visibility: 'public', title, body: '浏览测试正文' }
    const { doc: target } = await json(root, admin, 'POST', note)
    const { doc: newer } = await json(root, admin, 'POST', { ...note, title: title + ' 新条目' })
    const path = root + '/' + target.id
    const listing = '/library?q=' + encodeURIComponent(title)
    async function listedIDs() {
      const response = await request(listing)
      assert.ok(response.ok)
      const html = await response.text()
      for (const id of [target.id, newer.id]) {
        assert.ok(html.includes(`aria-describedby="library-views-${id}"`))
        assert.ok(html.includes(`id="library-views-${id}"`))
      }
      return [...html.matchAll(/\bid="library-item-(\d+)"/g)].map(match => Number(match[1]))
    }

    assert.equal(target.viewCount, 0)
    assert.deepEqual(await listedIDs(), [newer.id, target.id])
    for (const url of [listing + '&resource=' + target.id, '/library/' + target.id]) {
      const response = await request(url)
      assert.ok(response.ok)
      assert.ok((await response.text()).includes(note.body))
    }
    assert.equal((await request('/api/resource-views/' + target.id)).status, 405)
    assert.equal((await postView(target.id, { origin: null })).status, 403)
    assert.equal((await postView(target.id, { origin: 'https://other.example.invalid' })).status, 403)
    assert.equal((await json(path)).viewCount, 0)
    assert.equal((await json(root + '/' + newer.id)).viewCount, 0)

    const expected = [1, 2, 3, 4, 5, 6, 7, 8]
    const counts = await Promise.all(expected.map(async () => {
      const result = await postView(target.id)
      assert.equal(result.status, 200)
      return (await result.json()).viewCount
    }))
    assert.deepEqual(counts.sort((a, b) => a - b), expected)
    const stored = await json(path)
    assert.equal(stored.viewCount, expected.length)
    assert.equal(stored.updatedAt, target.updatedAt)
    assert.deepEqual(await listedIDs(), [newer.id, target.id])
  })

  await t.test('组内资料仅允许有权用户记录，普通收录和编辑 API 无法指定次数', async () => {
    const { doc } = await json(root, author, 'POST', {
      kind: 'note', title: '组内阅读 ' + suffix, body: '初稿', viewCount: 500,
    })
    const path = root + '/' + doc.id
    assert.equal(doc.viewCount, 0)
    assert.equal((await postView(doc.id)).status, 404)
    assert.equal((await postView(2147483647, { token: reader })).status, 404)
    assert.equal((await json(path, author)).viewCount, 0)

    const recorded = await postView(doc.id, { token: reader })
    assert.equal(recorded.status, 200)
    assert.equal((await recorded.json()).viewCount, 1)
    const edited = await request(path, author, 'PATCH', { viewCount: 900 })
    assert.ok(edited.ok || [400, 403, 422].includes(edited.status), String(edited.status))
    assert.equal((await json(path, reader)).viewCount, 1)
  })

  await t.test('成员的中文笔记可跨账号搜索，作者可以补充', async () => {
    const title = '怎样写摘要 ' + suffix
    const body = '正文记录 ' + marker + '，检查双栏阅读。'
    const { doc } = await json(root + '?depth=0', author, 'POST', { kind: 'note', topic: 'writing', title, body })
    const path = root + '/' + doc.id
    assert.equal(doc.visibility, 'internal')
    assert.equal(doc.topic, 'writing')
    assert.ok(Number.isSafeInteger(doc.topicRef) && doc.topicRef > 0)
    assert.equal((await json(topics + '/' + doc.topicRef, null)).legacyCode, 'writing')
    assert.equal((await json(path, reader)).body, body)
    denied(await request(path, null))
    const lookup = '/library?topic=writing&kind=note&q=' + encodeURIComponent(marker)
    const memberPage = await request(lookup, reader)
    assert.ok(memberPage.ok)
    const hrefs = [...(await memberPage.text()).matchAll(/\bhref="([^"]+)"/g)]
      .map(([, href]) => new URL(href.replaceAll('&amp;', '&'), base))
    assert.ok(hrefs.some((url) => url.pathname === '/library' && url.searchParams.get('resource') === String(doc.id)))
    const selected = await request(lookup + '&resource=' + doc.id, reader)
    assert.ok(selected.ok)
    assert.ok((await selected.text()).includes(body))
    for (const [url, token] of [
      [lookup + '&resource=' + doc.id, null],
      ['/library?topic=life&resource=' + doc.id, reader],
      ['/library?q=' + encodeURIComponent('无匹配资料 ' + suffix) + '&resource=' + doc.id, reader],
    ]) {
      const html = await (await request(url, token)).text()
      assert.ok(!html.includes(title) && !html.includes(body), url)
    }
    await json(path, author, 'PATCH', { body: marker + '修订' })
    const edited = await json(path + '?depth=0', reader)
    assert.equal(edited.body, marker + '修订')
    assert.equal(edited.topicRef, doc.topicRef)
    assert.equal(edited.topic, 'writing')
    denied(await request(path, reader, 'PATCH', { title: '其他成员的修改' }))
  })

  await t.test('同一主题可以收录网址，公开和组内即时切换', async () => {
    const { doc } = await json(root, admin, 'POST', {
      kind: 'link', topic: 'writing', title: 'LaTeX 文档', externalUrl: 'https://www.latex-project.org/help/documentation/', visibility: 'public',
    })
    const path = root + '/' + doc.id
    assert.equal((await json(path, null)).externalUrl, doc.externalUrl)
    await json(path, admin, 'PATCH', { visibility: 'internal' })
    denied(await request(path, null))
    assert.equal((await json(path, reader)).id, doc.id)
  })

  await t.test('管理员维护主题，空主题、旧代码和新关系按同一规则收录', async () => {
    const name = '新主题 ' + suffix
    const { doc: topic } = await json(topics, admin, 'POST', { name })
    const topicPath = topics + '/' + topic.id
    for (const token of [null, author, editor]) {
      denied(await request(topics, token, 'POST', { name: '越权创建 ' + suffix }))
      denied(await request(topicPath, token, 'PATCH', { name: '越权改名 ' + suffix }))
      denied(await request(topicPath, token, 'DELETE'))
    }
    denied(await request(topicPath, admin, 'DELETE'))
    denied(await request(topicPath, admin, 'PATCH', { legacyCode: 'writing' }))
    assert.equal((await json(topicPath, null)).legacyCode ?? null, null)

    const data = { kind: 'link', title: '可选主题链接 ' + suffix, externalUrl: 'https://example.org/' + suffix }
    const { doc } = await json(root + '?depth=0', author, 'POST', data)
    const path = root + '/' + doc.id + '?depth=0'
    assert.equal(doc.visibility, 'internal')
    assert.equal(doc.topicRef ?? null, null)
    assert.equal(doc.topic ?? null, null)
    assert.equal((await json(path, reader)).id, doc.id)
    denied(await request(path, null))
    denied(await request(path, author, 'PATCH', { visibility: 'public' }))

    const associated = (await json(path, author, 'PATCH', { topicRef: topic.id })).doc
    assert.equal(associated.topicRef, topic.id)
    assert.equal(associated.topic ?? null, null)
    invalid(await request(path, author, 'PATCH', { topicRef: topic.id, topic: 'writing' }))
    invalid(await request(path, author, 'PATCH', { topicRef: 2147483647 }))
    invalid(await request(path, author, 'PATCH', { topic: 'nonexistent' }))
    assert.equal((await json(path, reader)).topicRef, topic.id)

    const renamed = '已改名主题 ' + suffix
    assert.equal((await json(topicPath, admin, 'PATCH', { name: renamed })).doc.id, topic.id)
    assert.equal((await json(topicPath, null)).name, renamed)
    const filtered = await request('/library?topic=' + topic.id + '&resource=' + doc.id, reader)
    assert.ok(filtered.ok)
    const html = await filtered.text()
    assert.ok(html.includes(data.title) && html.includes(renamed))
    assert.equal((await json(path, reader)).topicRef, topic.id)

    const legacy = (await json(path, author, 'PATCH', { topic: 'writing' })).doc
    assert.equal(legacy.topic, 'writing')
    assert.equal((await json(topics + '/' + legacy.topicRef, null)).legacyCode, 'writing')
    const matching = (await json(path, author, 'PATCH', { topic: 'writing', topicRef: legacy.topicRef })).doc
    assert.equal(matching.topicRef, legacy.topicRef)
    const cleared = (await json(path, author, 'PATCH', { topicRef: null })).doc
    assert.equal(cleared.topicRef ?? null, null)
    assert.equal(cleared.topic ?? null, null)
  })

  await t.test('编辑可用原 multipart 合约上传，普通成员可取回原始字节', async () => {
    const title = '写作讨论记录 ' + suffix
    const bytes = Buffer.from('论文讨论记录\n' + marker)
    const form = new FormData()
    form.set('_payload', JSON.stringify({ title, kind: 'file', topic: 'writing' }))
    form.set('file', new Blob([bytes], { type: 'text/plain' }), 'notes.txt')
    denied(await request(root, null, 'POST', form))
    denied(await request(root, author, 'POST', form))
    const { doc } = await json(root + '?depth=0', editor, 'POST', form)
    assert.equal(doc.topic, 'writing')
    assert.equal((await json(topics + '/' + doc.topicRef, null)).legacyCode, 'writing')
    const path = root + '/file/' + encodeURIComponent(doc.filename)
    const download = await request(path, reader)
    assert.equal(download.status, 200)
    assert.match(download.headers.get('Cache-Control') ?? '', /no-store/)
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), bytes)
    const detail = await request('/library/' + doc.id, reader)
    assert.ok(detail.ok)
    assert.ok((await detail.text()).includes(title))
    const list = await request('/library?q=' + encodeURIComponent(title) + '&resource=' + doc.id, reader)
    assert.ok(list.ok)
    assert.ok(!(await list.text()).includes(doc.filename))
    denied(await request(path, null))
    await json(root + '/' + doc.id, admin, 'PATCH', { visibility: 'public' })
    assert.equal((await request(path, null)).status, 200)
    await json(root + '/' + doc.id, admin, 'PATCH', { visibility: 'internal' })
    denied(await request(path, null))
  })

  await t.test('图片馆藏直接下载保留原始 WebP 字节', async () => {
    const bytes = await readFile(new URL('../public/studio.webp', import.meta.url))
    const form = new FormData()
    form.set('_payload', JSON.stringify({ title: '书桌插画', kind: 'file', topic: 'life' }))
    form.set('file', new Blob([bytes], { type: 'image/webp' }), 'studio.webp')
    const { doc } = await json(root, admin, 'POST', form)
    const response = await request(root + '/file/' + encodeURIComponent(doc.filename), reader)
    assert.ok(response.ok)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes)
  })
})
