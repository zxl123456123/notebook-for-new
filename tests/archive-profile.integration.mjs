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
