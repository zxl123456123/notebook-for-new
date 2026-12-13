import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'

test('组内档案与公开团队资料', async (t) => {
  const base = new URL(process.env.GUIDES_TEST_BASE_URL)
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))
  const label = randomUUID().slice(0, 8)
  const archives = '/api/archives'
  const resources = '/api/resources'
  const profile = '/api/globals/team-profile'
  const date = '2026-03-01T00:00:00.000Z'
  const bytes = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64')

  function request(path, token, method = 'GET', data) {
    const headers = token ? { Authorization: 'JWT ' + token } : {}
    let body = data
    if (data !== undefined && !(data instanceof FormData)) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(data)
    }
    return fetch(new URL(path, base), { method, headers, body, redirect: 'manual' })
  }

  async function json(path, token, method, data) {
    const response = await request(path, token, method, data)
    assert.ok(response.ok, response.status + ' ' + path + (response.ok ? '' : ' ' + await response.text()))
    return response.json()
  }

  function denied(response) {
    assert.ok([401, 403, 404].includes(response.status), response.status + ' ' + response.url)
  }

  const { token: admin } = await json('/api/users/login', null, 'POST', {
    email: process.env.GUIDES_ADMIN_EMAIL, password: process.env.GUIDES_ADMIN_PASSWORD,
  })
  async function account(role) {
    const login = { email: role + '-archive-' + label + '@example.invalid', password: randomUUID() }
    await json('/api/users', admin, 'POST', { ...login, role })
    return (await json('/api/users/login', null, 'POST', login)).token
  }
  const editor = await account('editor')
  const member = await account('member')
  async function image(title) {
    const form = new FormData()
    form.set('_payload', JSON.stringify({ title, kind: 'file', topic: 'life' }))
    form.set('file', new Blob([bytes], { type: 'image/gif' }), 'activity.gif')
    return (await json(resources, editor, 'POST', form)).doc
  }

  await t.test('组会检索跨页、上海日期边界和同一份资料的场次返回', async (t) => {
    assert.equal((await json(archives + '?limit=1&depth=0', member)).totalDocs, 0, 'Use an empty test archive')
    const meetings = new Map()
    const archiveIDs = []
    const resourceIDs = []
    t.after(async () => {
      for (const id of archiveIDs) await json(archives + '/' + id, admin, 'DELETE')
      for (const id of resourceIDs) await json(resources + '/' + id, admin, 'DELETE')
      assert.equal((await json(archives + '?limit=1&depth=0', admin)).totalDocs, 0)
    })
    const file = await image('组会原件 ' + label)
    resourceIDs.push(file.id)
    const { doc: link } = await json(resources, admin, 'POST', {
      kind: 'link', topic: 'meetings', title: '公开阅读 ' + label, externalUrl: 'https://example.org/', visibility: 'public',
    })
    resourceIDs.push(link.id)
    async function add(data) {
      const { doc } = await json(archives, editor, 'POST', data)
      archiveIDs.push(doc.id)
      return doc.id
    }
    async function meeting(code, instant, title = '云图', presenter = '测试甲', files = []) {
      const id = await add({ kind: 'meeting', title: title + ' ' + code + ' ' + label, presenter, date: instant, resources: files })
      meetings.set(id, code)
    }
    const start = '2026-03-01'
    const end = '2026-03-31'
    const span = { start, end }
    const first = '2026-02-28T16:00:00.000Z'
    await meeting('C-', '2026-02-28T15:59:59.999Z')
    await meeting('M01', first, '云图', '测试乙、测试甲', [file.id, link.id])
    await meeting('M02', first, '云图', '测试甲', [file.id])
    for (let n = 3; n <= 9; n++) await meeting('M0' + n, '2026-03-0' + n + 'T04:00:00Z')
    await meeting('K', '2026-03-27T04:00:00Z', '云图 50%_A\\B &+#', '')
    await meeting('J', '2026-03-28T04:00:00Z', '校准 50XQAB')
    await meeting('M10', '2026-03-31T15:59:59.999Z')
    await meeting('C+', '2026-03-31T16:00:00.000Z')
    for (let n = 1; n <= 7; n++) await meeting('F' + n, '2026-04-0' + (n + 1) + 'T04:00:00Z', '校验', '测试丁')
    const photos = []
    for (let n = 1; n <= 2; n++) {
      const photo = await image('照片 ' + n + ' ' + label)
      photos.push(photo.id)
      resourceIDs.push(photo.id)
    }
    for (let n = 1; n <= 8; n++) await add({ kind: 'album', date, title: '相册 ' + n })
    await add({ kind: 'album', date, title: '云图相册 ' + label, resources: photos })

    const path = params => '/archive?' + new URLSearchParams({ view: 'meetings', ...params })
    async function markup(url, token = member) {
      const response = await request(url, token)
      assert.equal(response.status, 200, url)
      return (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>|<!--.*?-->/g, '').replaceAll('&amp;', '&')
    }
    const rows = html => Array.from(html.matchAll(/<details\b([^>]*\bid="record-(\d+)"[^>]*)>([\s\S]*?)<\/details>/g),
      ([, attrs, id, content]) => ({ id: Number(id), code: meetings.get(Number(id)), open: /\bopen\b/.test(attrs), content }))
    const codes = html => rows(html).map(row => row.code).join(' ')
    function href(html, pattern) {
      const result = html.match(pattern)?.[1]
      assert.ok(result, String(pattern))
      assert.equal(new URL(result, base).origin, base.origin)
      return result
    }
    const next = html => href(html, /href="([^"]+)">下一页/)
    const home = await markup('/archive')
    assert.equal(codes(home), 'F7 F6 F5 F4 F3 F2 F1 C+')
    assert.equal(codes(await markup(next(await markup(next(home))))), 'M04 M03 M02 M01 C-')
    for (const [params, count] of [[{ start }, 20], [{ end }, 13], [span, 12], [{ q: '云图' }, 13], [{ q: '测试甲' }, 13]]) {
      assert.ok((await markup(path(params))).includes('找到 ' + count + ' 次组会'), JSON.stringify(params))
    }
    assert.equal(codes(await markup(path({ start, end: start }))), 'M02 M01')
    assert.equal(codes(await markup(path({ start: end, end }))), 'M10')
    assert.equal(codes(await markup(path({ end: '9999-12-31' }))), codes(home))
    assert.equal(codes(await markup(path({ start: '0001-01-02' }))), codes(home))
    assert.equal(codes(await markup(path({ end: '0001-01-01' }))), '')
    const query = { q: '云图', ...span }
    const results = await markup(path(query))
    assert.equal(codes(results), 'M10 K M09 M08 M07 M06 M05 M04')
    assert.ok(results.includes('找到 11 次组会'))
    assert.equal(next(results), path({ ...query, page: 2 }))
    assert.equal(codes(await markup(path({ ...span, q: '测试甲' }))), 'M10 J M09 M08 M07 M06 M05 M04')
    assert.equal(codes(await markup(path({ q: '  测试乙  ' }))), 'M01')
    assert.equal(codes(await markup(path({ q: '测\r\n试乙', ...span }))), 'M01')
    for (const q of ['%', '_', '\\', '50%_A\\B &+#']) assert.equal(codes(await markup(path({ q }))), 'K')
    assert.match(await markup(path({ q: '不会命中' })), /没有找到符合条件的组会/)
    assert.match(await markup(path({ ...query, page: 9 })), /返回第一页/)
    for (const url of [path({ start: end, end: start }), path({ end: '2026-02-30' }), path({ start: '0001-01-01' }),
      '/archive?q=x&q=y', '/archive?start=&start=']) {
      const invalid = await markup(url)
      assert.match(invalid, /role="alert"/)
      assert.equal(rows(invalid).length, 0)
      assert.ok(!invalid.includes('archive-matches'))
    }
    const clipped = '甲'.repeat(119)
    const long = await markup(path({ q: clipped + '🧪' }))
    assert.ok(long.includes('value="' + clipped + '"'))

    const second = await markup(next(results))
    assert.equal(codes(second), 'M03 M02 M01')
    assert.equal(href(second, /href="([^"]+)">返回上一页/), path(query))
    assert.match(rows(second)[0].content, /暂无资料/)
    const download = resources + '/file/' + encodeURIComponent(file.filename)
    for (const row of rows(second).slice(1)) {
      const source = path({ ...query, page: 2, record: row.id }) + '#record-' + row.id
      const detail = href(row.content, /href="(\/library\/[^"]+)"/)
      assert.equal(detail, '/library/' + file.id + '?from=' + encodeURIComponent(source))
      const reading = await markup(detail)
      const back = href(reading, /class="back-link" href="([^"]+)"/)
      assert.equal(back, source)
      assert.ok(reading.includes('href="' + download + '"'))
      assert.deepEqual(Buffer.from(await (await request(download, member)).arrayBuffer()), bytes)
      const returned = await markup(back)
      assert.equal(codes(returned), codes(second))
      assert.deepEqual(rows(returned).filter(item => item.open).map(item => item.id), [row.id])
      const legacy = await markup('/archive?view=meetings&page=3&record=' + row.id)
      assert.deepEqual(rows(legacy).filter(item => item.open).map(item => item.id), [row.id])
      const redirect = await request(source, null)
      assert.ok([307, 308].includes(redirect.status))
      const login = new URL(redirect.headers.get('location'), base)
      assert.equal(login.pathname, '/login')
      assert.equal(login.searchParams.get('next'), source)
      assert.ok((await markup(login, null)).includes('name="next" value="' + source + '"'))
    }
    for (const bad of ['//example.invalid/archive', '/archive?q=x&q=y', path(query) + '&extra=x',
      path(query) + '&record=1#record-2', path({ q: '云'.repeat(230) })]) {
      const page = await markup('/login?next=' + encodeURIComponent(bad), null)
      assert.ok(!page.includes('name="next" value="' + bad + '"'))
    }

    const album = await markup('/archive?view=albums&q=不存在&start=invalid')
    assert.ok(album.includes('云图相册 ' + label))
    assert.ok(!album.includes('archive-search'))
    assert.equal(next(album), '/archive?view=albums&page=2')
    assert.ok((await markup(next(album))).includes('相册 1'))
    for (const url of [path(query), path({ q: '不存在' }), path({ start: end, end: start })]) {
      const response = await request(url, null)
      assert.ok([307, 308].includes(response.status))
      const text = (await response.text()) + JSON.stringify([...response.headers])
      for (const hidden of [label, file.filename, 'archive-meeting', 'archive-matches', '暂无资料', '测试乙']) {
        assert.ok(!text.includes(hidden), hidden)
      }
    }
    for (const url of [archives + '?depth=1', resources + '/' + file.id, download, '/archive/thumbnail/' + file.id]) {
      denied(await request(url, null))
    }
    assert.equal((await json(resources + '/' + link.id, null)).id, link.id)
    for (const [code, day, instant] of [
      ['年界', '2027-01-01', '2026-12-31T16:00:00Z'],
      ['闰日', '2024-02-29', '2024-02-28T16:00:00Z'],
      ['历史', '1990-07-01', '1990-06-30T15:00:00Z'],
    ]) {
      await meeting(code, instant)
      assert.equal(codes(await markup(path({ start: day, end: day }))), code)
    }
  })

  await t.test('旧模式首页没有回放入口，直接访问回放页返回 404', async () => {
    const home = await request('/')
    assert.equal(home.status, 200)
    const markup = (await home.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
    assert.doesNotMatch(markup, /<a\b[^>]*\shref="\/evolution"/)
    assert.equal((await request('/evolution')).status, 404)
  })

  await t.test('档案上传入口按身份显示，旧上传书签跳转到对应页面', async () => {
    const upload = '/admin/collections/resources/create'
    for (const [token, destination] of [[member, '/archive'], [editor, upload], [admin, upload]]) {
      const legacyEntry = await request('/library/new?kind=file', token)
      assert.ok([307, 308].includes(legacyEntry.status), String(legacyEntry.status))
      const location = legacyEntry.headers.get('location')
      assert.ok(location)
      const redirected = new URL(location, base)
      assert.equal(redirected.origin, base.origin)
      assert.equal(redirected.pathname, destination)
      const archive = await request('/archive', token)
      assert.ok(archive.ok)
      assert.equal((await archive.text()).includes('href="' + upload), token !== member)
    }
  })

  await t.test('组会保留原件顺序，组内相册约束公开与删除', async () => {
    const photo = await image('活动照 ' + label)
    const { doc: link } = await json(resources, admin, 'POST', {
      kind: 'link', topic: 'meetings', title: '讨论文献 ' + label, externalUrl: 'https://example.org/', visibility: 'public',
    })
    const meetingData = { kind: 'meeting', date, title: '组会 ' + label, presenter: '汇报人甲', resources: [link.id, photo.id] }
    const albumData = { kind: 'album', date, title: '活动 ' + label, resources: [photo.id] }
    denied(await request(archives, member, 'POST', meetingData))
    denied(await request(archives, null, 'POST', meetingData))
    const { doc: meeting } = await json(archives, editor, 'POST', meetingData)
    const { doc: album } = await json(archives, admin, 'POST', albumData)
    const meetingPath = archives + '/' + meeting.id
    const albumPath = archives + '/' + album.id
    const filePath = resources + '/file/' + encodeURIComponent(photo.filename)
    const resourcePath = resources + '/' + photo.id
    const thumbnailPath = '/archive/thumbnail/' + photo.id
    const record = await json(meetingPath + '?depth=1', member)
    assert.equal(record.presenter, meetingData.presenter)
    assert.deepEqual(record.resources.map((resource) => resource.id), [link.id, photo.id])
    assert.equal((await json(archives + '?where[kind][equals]=album&where[id][equals]=' + album.id, member)).totalDocs, 1)
    for (const path of [archives, meetingPath, albumPath, resourcePath, filePath, thumbnailPath]) denied(await request(path, null))
    const thumbnail = await request(thumbnailPath, member)
    assert.equal(thumbnail.status, 200)
    assert.equal(thumbnail.headers.get('content-type'), 'image/webp')
    assert.match(thumbnail.headers.get('cache-control'), /no-store/)
    assert.equal(Buffer.from(await thumbnail.arrayBuffer()).toString('ascii', 8, 12), 'WEBP')
    assert.equal((await json(resources + '/' + link.id, null)).id, link.id)
    denied(await request(meetingPath, member, 'PATCH', { title: '无权编辑' }))
    denied(await request(meetingPath, member, 'DELETE'))
    assert.equal((await request(albumPath, editor, 'PATCH', { resources: [link.id] })).status, 400)
    const deletion = await request(resourcePath, admin, 'DELETE')
    assert.equal(deletion.status, 409)
    const message = await deletion.text()
    assert.ok(message.includes(meetingData.title) && message.includes(albumData.title), message)
    const file = await request(filePath, member)
    assert.equal(file.status, 200)
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), bytes)
    const source = '/archive?view=meetings&page=2&record=' + meeting.id + '#record-' + meeting.id
    const fileDetail = await request('/library/' + photo.id + '?from=' + encodeURIComponent(source), member)
    assert.ok(fileDetail.ok)
    const html = await fileDetail.text()
    assert.ok(html.includes('href="' + source.replaceAll('&', '&amp;') + '"'))
    assert.ok(html.includes('href="' + filePath + '"'))
    assert.equal((await request(resourcePath, admin, 'PATCH', { visibility: 'public' })).status, 409)
    await json(albumPath, editor, 'PATCH', { resources: [] })
    assert.equal((await json(resourcePath, member)).visibility, 'internal')
    denied(await request(filePath, null))
    await json(resourcePath, admin, 'PATCH', { visibility: 'public' })
    assert.equal((await request(albumPath, editor, 'PATCH', { resources: [photo.id] })).status, 400)
    assert.equal((await request(resourcePath, admin, 'DELETE')).status, 409)
    await json(meetingPath, editor, 'PATCH', { resources: [link.id] })
    await json(resourcePath, admin, 'DELETE')
    denied(await request(filePath, admin))
    await json(albumPath, editor, 'DELETE')
  })

  await t.test('同时入册与改公开只有一方能够写入', async () => {
    const photo = await image('并发活动照 ' + label)
    const { doc: album } = await json(archives, editor, 'POST', { kind: 'album', title: '并发相册 ' + label, date })
    const albumPath = archives + '/' + album.id
    const resourcePath = resources + '/' + photo.id
    const [add, publish] = await Promise.all([
      request(albumPath, editor, 'PATCH', { resources: [photo.id] }),
      request(resourcePath, admin, 'PATCH', { visibility: 'public' }),
    ])
    assert.notEqual(add.ok, publish.ok, '入册 HTTP ' + add.status + '，改公开 HTTP ' + publish.status)
    assert.equal((await json(resourcePath, member)).visibility, add.ok ? 'internal' : 'public')
    assert.deepEqual((await json(albumPath + '?depth=0', member)).resources ?? [], add.ok ? [photo.id] : [])
    if (add.ok) assert.equal(publish.status, 409)
    else assert.equal(add.status, 400)
  })

  await t.test('编辑拟稿和管理员发布独立于公开读者', async (t) => {
    const original = await json(profile, null)
    const originalDraft = await json(profile + '?draft=true', admin)
    const publicFields = (doc) => ({
      introduction: doc.introduction ?? '', people: doc.people ?? [], works: doc.works ?? [],
    })
    t.after(async () => {
      await json(profile, admin, 'POST', { ...publicFields(original), _status: original._status ?? 'draft' })
      if (originalDraft._status === 'draft') {
        await json(profile + '?draft=true', admin, 'POST', { ...publicFields(originalDraft), _status: 'draft' })
      }
    })
    const work = (name, year) => ({
      title: name + ' ' + label, year, url: 'https://example.org/' + label + '/' + encodeURIComponent(name),
    })
    const oldest = work('早期成果', '2017')
    const noYear = { ...work('缺年成果'), summary: '未标年份的项目简介 ' + label }
    const tiedFirst = work('同年第一篇', ' 2024年 ')
    const range = work('跨年成果', '2021–2025')
    const latest = work('最近成果', '2026')
    const tiedSecond = work('同年第二篇', '2024')
    const textYear = work('待定成果', '待核实')
    const sortedWorks = [latest, tiedFirst, tiedSecond, oldest, noYear, range, textYear]

    async function checkPublicRows(path, expected) {
      const response = await request(path, null)
      assert.equal(response.status, 200)
      const html = await response.text()
      // Match only visible-page markup, excluding Next's serialized component data.
      const section = html.match(/<section\b[^>]*\bid="work"[^>]*>([\s\S]*?)<\/section>/)?.[1]
      assert.ok(section, 'Missing work section on ' + path)
      const anchors = [...section.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)]
      const rows = anchors.filter(([, attrs]) => /\bclass="paper-row"/.test(attrs))
      assert.deepEqual(rows.map(([, attrs, content]) => ({
        title: content.match(/<span\b[^>]*\bclass="paper-title"[^>]*>([^<]+)<\/span>/)?.[1],
        url: attrs.match(/\bhref="([^"]+)"/)?.[1],
      })), expected.map(({ title, url }) => ({ title, url })), path)
      if (path === '/about') {
        assert.ok(!section.includes('class="paper-group"'), 'Legacy works use a plain list')
        assert.ok(section.includes(noYear.summary))
      }
      return html
    }
    const draft = {
      introduction: '团队简介 ' + label,
      people: [{ name: '测试成员 ' + label, role: '研究人员' }],
      works: [oldest, noYear, tiedFirst, range, latest, tiedSecond, textYear],
      _status: 'draft',
    }
    for (const reader of [null, member]) {
      denied(await request(profile + '?draft=true', reader, 'POST', draft))
      denied(await request(profile + '/versions', reader))
    }
    const unsourcedWorks = [draft.works[0], { title: '待核对来源 ' + label }]
    await json(profile + '?draft=true', editor, 'POST', { ...draft, works: unsourcedWorks })
    const unsourcedPublication = await request(profile, admin, 'POST', { _status: 'published' })
    assert.equal(unsourcedPublication.status, 400)
    assert.ok((await unsourcedPublication.text()).includes('works.1.url'))
    assert.equal((await json(profile + '?draft=true', editor)).people[0].name, draft.people[0].name)
    denied(await request(profile, editor, 'POST', { _status: 'published' }))
    denied(await request(profile, editor, 'POST', { _status: 'draft' }))
    for (const reader of [null, member]) {
      assert.notEqual((await json(profile, reader)).introduction, draft.introduction)
      assert.notEqual((await json(profile + '?draft=true', reader)).introduction, draft.introduction)
    }
    await json(profile, admin, 'POST', { ...draft, _status: 'published' })
    const released = await json(profile, null)
    assert.equal(released._status, 'published')
    assert.equal(released.people[0].name, draft.people[0].name)
    assert.deepEqual(released.works.map(item => item.title), draft.works.map(item => item.title))
    await checkPublicRows('/', sortedWorks.slice(0, 3))
    assert.ok((await checkPublicRows('/about', sortedWorks)).includes(draft.people[0].name))
    for (const url of ['', 'javascript:void(0)']) {
      const invalidEdit = await request(profile, admin, 'POST', {
        works: [{ ...released.works[0], url }],
      })
      assert.equal(invalidEdit.status, 400)
    }
    assert.equal((await json(profile, null)).works[0].url, draft.works[0].url)
    const draftOnly = work('草稿成果', '2029')
    await json(profile + '?draft=true', editor, 'POST', { introduction: '下一版 ' + label, works: [draftOnly], _status: 'draft' })
    const nextDraft = await json(profile + '?draft=true', editor)
    assert.equal(nextDraft.introduction, '下一版 ' + label)
    assert.equal(nextDraft.works[0].title, draftOnly.title)
    await checkPublicRows('/', sortedWorks.slice(0, 3))
    await checkPublicRows('/about', sortedWorks)
    for (const reader of [null, member]) {
      assert.equal((await json(profile, reader)).introduction, draft.introduction)
      assert.equal((await json(profile + '?draft=true', reader)).introduction, draft.introduction)
    }
    await json(profile, admin, 'POST', { _status: 'draft' })
    assert.notEqual((await json(profile, null))._status, 'published')
    assert.ok(!(await (await request('/about', null)).text()).includes(draft.people[0].name))
  })
})
