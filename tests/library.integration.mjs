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
