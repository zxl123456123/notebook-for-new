import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'

const app = new URL(process.env.GUIDES_TEST_BASE_URL)
const proxy = new URL(process.env.NOTEBOOK_PROXY_URL)
const email = process.env.GUIDES_ADMIN_EMAIL
const password = process.env.GUIDES_ADMIN_PASSWORD
assert.equal(process.env.NOTEBOOK_TEST_INSTANCE, 'disposable')
assert.match(email, /@example\.invalid$/)
assert.ok(password)
for (const base of [app, proxy]) {
  assert.equal(base.protocol, 'http:')
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) && base.port)
}
assert.notEqual(app.port, proxy.port)

function request(base, path, options) {
  return fetch(new URL(path, base), { ...options, redirect: 'manual' })
}

async function page(base, path, headers, status = 200) {
  const response = await request(base, path, { headers })
  assert.equal(response.status, status, path)
  const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  const links = [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/gi)].map(match => match[1].replaceAll('&amp;', '&'))
  const back = html.match(/<a\b[^>]*class="back-link"[^>]*href="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&')
  return { html, links, back }
}

async function post(path, data, token) {
  const headers = token ? { Authorization: 'JWT ' + token } : {}
  const form = data instanceof FormData
  if (!form) headers['Content-Type'] = 'application/json'
  const response = await request(app, path, { method: 'POST', headers, body: form ? data : JSON.stringify(data) })
  assert.ok(response.ok, path + ' ' + response.status)
  return response.json()
}

const routes = ['/', '/about', '/alumni', '/library', '/guides']
const restricted = /^\/(?:login|archive|admin|research-preview|library\/(?:new|\d+\/edit)|api\/resources\/file)(?:[/?#]|$)/

test('公开代理和组内直达在同一构建显示不同入口', async () => {
  for (const path of [...routes, '/missing-theme-page']) {
    const status = routes.includes(path) ? 200 : 404
    const guest = await page(proxy, path, { 'X-Notebook-Public': '0', Cookie: 'reading-theme=light' }, status)
    const local = await page(app, path, {}, status)
    assert.deepEqual(guest.links.filter(link => restricted.test(link)), [], path)
    for (const link of routes) assert.ok(guest.links.includes(link), path + ' → ' + link)
    assert.ok(local.links.includes('/archive'), path)
    assert.ok(local.links.some(href => /^\/login(?:\?|$)/.test(href)), path)
    assert.ok(!local.links.includes('/admin'), path + ' → anonymous management link')
    assert.ok(guest.html.includes('data-reading-theme="light"'))
    assert.ok(guest.html.includes('data-theme-switch'))
    if (path === '/guides' || path === '/library') {
      assert.ok(local.links.includes('/login?next=' + encodeURIComponent(path)))
      const empty = path === '/guides' ? '暂无公开指南' : '暂无公开资料'
      if (!guest.html.includes('class="guide-list"') && !guest.html.includes('class="library-list"')) {
        assert.ok(guest.html.includes(empty))
        assert.ok(guest.html.includes('href="/about#work">浏览论文'))
        assert.ok(guest.html.includes('href="/">返回首页'))
      }
    }
  }
})

test('公开代理保留分段预取的缓存键，不反复重定向', async () => {
  const headers = {
    RSC: '1',
    'Next-Router-Prefetch': '1',
    'Next-Router-Segment-Prefetch': '/_tree',
    'Next-Url': '/library',
  }
  // Ask this build for its canonical key instead of duplicating the Next.js hash algorithm.
  const canonical = await request(app, '/about', { headers })
  assert.equal(canonical.status, 307)
  const target = canonical.headers.get('location')
  assert.match(target, /^\/about\?_rsc=[\w-]+$/)
  for (const base of [app, proxy]) {
    const response = await request(base, target, { headers })
    assert.equal(response.status, 200, base.origin)
    assert.match(response.headers.get('content-type'), /^text\/x-component/)
    if (base === proxy) assert.doesNotMatch(await response.text(), /"href":"\/(?:login|admin|archive)"/)
  }
})

test('筛选未命中可以清除，受限入口仍拒绝访问', async () => {
  for (const path of ['/library', '/guides']) {
    const { html, links } = await page(proxy, path + '?q=' + randomUUID())
    assert.match(html, /没有找到/)
    assert.doesNotMatch(html, /暂无公开(?:资料|指南)/)
    assert.ok(html.includes('href="' + path + '">清除'))
    assert.deepEqual(links.filter(link => restricted.test(link)), [])
  }
  for (const path of ['/login', '/login/history', '/login/recent', '/admin', '/library/new', '/library/1/edit', '/research-preview/1']) {
    assert.equal((await request(proxy, path)).status, 403)
  }
  const archive = await request(proxy, '/archive')
  assert.equal(archive.status, 307)
  assert.match(archive.headers.get('location'), /^\/login\?next=/)
})

test('公开详情仅返回资料列表，保留合法筛选和组内场次', async () => {
  const { token } = await post('/api/users/login', { email, password })
  const marker = randomUUID()
  const { doc } = await post('/api/resources', {
    kind: 'note', title: '入口 ' + marker, body: marker, visibility: 'public',
  }, token)
  const archive = '/archive?view=meetings&page=2&record=31#record-31'
  const detail = from => '/library/' + doc.id + '?from=' + encodeURIComponent(from)
  for (const from of [archive, 'https://example.invalid/', '/library?page=2&page=3', '/library?resource=0']) {
    const { links, back } = await page(proxy, detail(from))
    assert.equal(back, '/library')
    assert.ok(!links.includes(from))
    assert.deepEqual(links.filter(link => restricted.test(link)), [])
  }
  const { back } = await page(proxy, detail('/library?q=paper&kind=note&page=2&mode=edit&resource=' + doc.id))
  assert.equal(back, '/library?q=paper&kind=note&page=2')
  const member = await page(app, detail(archive), { Authorization: 'JWT ' + token })
  assert.equal(member.back, archive)
})

test('代理不转发用户身份，公开文件仅显示限制说明，组内保留原件', async () => {
  const { token } = await post('/api/users/login', { email, password })
  const headers = { Authorization: 'JWT ' + token, Cookie: 'payload-token=' + token }
  const title = '内部专用 ' + randomUUID()
  const privateText = randomUUID()
  const { doc: note } = await post('/api/resources', { kind: 'note', title, body: privateText }, token)
  const path = '/library?q=' + encodeURIComponent(title)
  assert.ok((await page(app, path, headers)).html.includes('library-item-' + note.id + '"'))
  const anonymous = await page(proxy, path, headers)
  assert.match(anonymous.html, /没有找到符合条件的资料/)
  const blocked = await request(proxy, '/library/' + note.id, { headers })
  assert.ok(!(await blocked.text()).includes(privateText))
  const form = new FormData()
  form.set('_payload', JSON.stringify({ kind: 'file', title: '下载检查 ' + randomUUID(), visibility: 'public' }))
  form.set('file', new Blob(['entry sample'], { type: 'text/plain' }), 'entry.txt')
  const { doc } = await post('/api/resources', form, token)
  const file = '/api/resources/file/' + encodeURIComponent(doc.filename)
  const guest = await page(proxy, '/library/' + doc.id, headers)
  assert.match(guest.html, /当前入口无法下载原件/)
  assert.ok(!guest.links.includes(file))
  assert.equal(guest.back, '/library')
  assert.equal((await request(proxy, file, { headers })).status, 403)
  assert.ok((await page(app, '/library/' + doc.id, headers)).links.includes(file))
  assert.equal(await (await request(app, file, { headers })).text(), 'entry sample')
})
