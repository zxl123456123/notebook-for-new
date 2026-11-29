import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('共享馆藏的收录、阅读、修改与可见范围', async (t) => {
  const base = new URL(process.env.GUIDES_TEST_BASE_URL)
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))
  const suffix = randomUUID()
  const marker = '写作检索' + suffix.slice(0, 8)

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

  async function denied(result) {
    assert.ok([401, 403, 404].includes(result.status), result.status + ' ' + result.url)
  }

  const adminCredentials = { email: process.env.GUIDES_ADMIN_EMAIL, password: process.env.GUIDES_ADMIN_PASSWORD }
  const { token: admin } = await json('/api/users/login', null, 'POST', adminCredentials)
  const members = []
  for (const name of ['author', 'reader']) {
    const login = { email: name + '-' + suffix + '@example.invalid', password: randomUUID() }
    await json('/api/users', admin, 'POST', { ...login, role: 'member' })
    members.push((await json('/api/users/login', null, 'POST', login)).token)
  }
  const [author, reader] = members
  const root = '/api/resources'

  await t.test('成员的中文笔记可跨账号搜索，作者可以补充', async () => {
    const { doc } = await json(root, author, 'POST', { kind: 'note', topic: 'writing', title: '怎样写摘要', body: marker })
    const path = root + '/' + doc.id
    assert.equal(doc.visibility, 'internal')
    assert.equal((await json(path, reader)).body, marker)
    await denied(await request(path, null))
    const lookup = '/library?topic=writing&kind=note&q=' + encodeURIComponent(marker)
    const memberPage = await request(lookup, reader)
    assert.ok(memberPage.ok)
    const detailLink = new RegExp('href="/library/' + doc.id + '(?:[?][^"]*)?"')
    assert.match(await memberPage.text(), detailLink)
    assert.doesNotMatch(await (await request(lookup, null)).text(), detailLink)
    await json(path, author, 'PATCH', { body: marker + '修订' })
    assert.equal((await json(path, reader)).body, marker + '修订')
    await denied(await request(path, reader, 'PATCH', { title: '其他成员的修改' }))
  })

  await t.test('同一主题可以收录网址，公开和组内即时切换', async () => {
    const { doc } = await json(root, admin, 'POST', {
      kind: 'link', topic: 'writing', title: 'LaTeX 文档', externalUrl: 'https://www.latex-project.org/help/documentation/', visibility: 'public',
    })
    const path = root + '/' + doc.id
    assert.equal((await json(path, null)).externalUrl, doc.externalUrl)
    await json(path, admin, 'PATCH', { visibility: 'internal' })
    await denied(await request(path, null))
    assert.equal((await json(path, reader)).id, doc.id)
  })

  await t.test('文件与馆藏条目共用权限，成员取回原始字节', async () => {
    const bytes = Buffer.from('论文讨论记录\n' + marker)
    const form = new FormData()
    form.set('_payload', JSON.stringify({ title: '写作讨论记录', kind: 'file', topic: 'writing' }))
    form.set('file', new Blob([bytes], { type: 'text/plain' }), 'notes.txt')
    const { doc } = await json(root, author, 'POST', form)
    const path = root + '/file/' + encodeURIComponent(doc.filename)
    const download = await request(path, reader)
    assert.equal(download.status, 200)
    assert.match(download.headers.get('Cache-Control') ?? '', /no-store/)
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), bytes)
    await denied(await request(path, null))
    await json(root + '/' + doc.id, admin, 'PATCH', { visibility: 'public' })
    assert.equal((await request(path, null)).status, 200)
    await json(root + '/' + doc.id, admin, 'PATCH', { visibility: 'internal' })
    await denied(await request(path, null))
  })

  await t.test('图片馆藏直接下载保留原始 WebP 字节', async () => {
    const bytes = await readFile(new URL('../public/studio.webp', import.meta.url))
    const form = new FormData()
    form.set('_payload', JSON.stringify({ title: '书桌插画', kind: 'file', topic: 'life' }))
    form.set('file', new Blob([bytes], { type: 'image/webp' }), 'studio.webp')
    const { doc } = await json(root, author, 'POST', form)
    const response = await request(root + '/file/' + encodeURIComponent(doc.filename), reader)
    assert.ok(response.ok)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes)
  })
})
