import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'

// Read HTML controls only. Next also serializes component props in script elements.
function markup(html) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
}

function links(html) {
  return [...markup(html).matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(([, href]) => href.replaceAll('&amp;', '&'))
}

function backLink(html) {
  const anchor = markup(html).match(/<a\b[^>]*class="back-link"[^>]*>/)?.[0]
  assert.ok(anchor, 'Missing return link')
  return links(anchor)[0]
}

function loginForm(html) {
  const form = markup(html).match(/<form\b[^>]*class="login-form"[^>]*>([\s\S]*?)<\/form>/)?.[1]
  assert.ok(form, 'Missing sign-in form')
  const data = new FormData()
  for (const [input] of form.matchAll(/<input\b[^>]*>/g)) {
    if (!input.includes('type="hidden"')) continue
    const name = input.match(/\bname="([^"]+)"/)?.[1]
    const value = input.match(/\bvalue="([^"]*)"/)?.[1] ?? ''
    if (name) data.append(name, value.replaceAll('&quot;', '"').replaceAll('&amp;', '&'))
  }
  return data
}

test('在独立回环测试站验证成员身份、资料权限和登录回跳', async t => {
  const base = new URL(process.env.GUIDES_TEST_BASE_URL)
  assert.equal(base.protocol, 'http:')
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) && base.port)
  const email = process.env.GUIDES_ADMIN_EMAIL
  const password = process.env.GUIDES_ADMIN_PASSWORD
  assert.match(email ?? '', /@example\.invalid$/)
  assert.ok(password)
  const suffix = randomUUID().slice(0, 8)
  const single = process.env.LIBRARY_SINGLE_COLUMN === '1'

  async function request(path, { token, data, cookie, publicReading } = {}, statuses = [200]) {
    const url = new URL(path, base)
    assert.equal(url.origin, base.origin)
    const headers = data instanceof FormData ? { Origin: base.origin } : {}
    if (publicReading) headers['X-Notebook-Public'] = '1'
    if (token) headers.Authorization = 'JWT ' + token
    if (cookie) headers.Cookie = cookie
    const json = data && !(data instanceof FormData)
    if (json) headers['Content-Type'] = 'application/json'
    const response = await fetch(url, {
      method: data ? 'POST' : 'GET', redirect: 'manual', headers, body: json ? JSON.stringify(data) : data,
    })
    assert.ok(statuses.includes(response.status), path + ' returned HTTP ' + response.status)
    return response
  }

  async function api(path, token, data) {
    return (await request(path, { token, data }, [200, 201])).json()
  }

  async function page(path, token) {
    return (await request(path, { token })).text()
  }

  const { token: admin } = await api('/api/users/login', null, { email, password })
  async function account(prefix, role) {
    const credentials = { email: prefix + suffix + '@example.invalid', password: randomUUID() }
    await api('/api/users', admin, { ...credentials, role })
    const { token } = await api('/api/users/login', null, credentials)
    return { token, ...credentials }
  }

  const author = await account('a-', 'member')
  const reader = await account('b-', 'member')
  const editor = await account('editor-', 'editor')
  const { doc: note } = await api('/api/resources', author.token, {
    title: '受限笔记-' + suffix, body: '内部正文-' + suffix, kind: 'note',
  })
  const detail = '/library/' + note.id
  const list = '/library?q=paper&kind=note&page=2'

  await t.test('匿名和四个独立账号的页头、页脚、档案管理和作者权限互相隔离', async () => {
    for (const [user, manage, edit] of [[author, false, true], [reader, false, false], [editor, true, false], [{ token: admin, email }, true, true]]) {
      const html = await page(detail, user.token)
      const header = markup(html).match(/<header\b[^>]*class="site-header"[^>]*>([\s\S]*?)<\/header>/)?.[1]
      assert.ok(header?.includes('account-trigger') && !header.includes(user.email))
      if (user === author || user === reader) assert.ok(header.includes(user.email.split('@')[0]))
      if (user === editor) assert.ok(header.includes('edito…' + suffix.slice(-4)))
      assert.ok(!html.includes(user.token))
      assert.ok(!html.includes((user === author ? reader : author).email))
      assert.ok(html.includes(note.title) && html.includes(note.body))
      assert.equal(links(html).includes(detail + '/edit'), edit)
      const footer = markup(html).match(/<footer\b[^>]*>([\s\S]*?)<\/footer>/)?.[1]
      assert.ok(footer)
      assert.equal(links(footer).includes('/admin'), manage)
      const archive = links(await page('/archive', user.token))
      assert.equal(archive.includes('/admin/collections/resources/create'), manage)
      assert.equal(archive.includes('/admin/collections/archives'), manage)
    }
    const guest = await page('/library')
    assert.ok(markup(guest).includes('成员登录') && !links(guest).includes('/admin'))
    assert.ok(!guest.includes(author.email) && !guest.includes(note.title))
    const response = await request('/library', { publicReading: true })
    const publicPage = await response.text()
    assert.ok(!links(publicPage).some(href => /^\/(login|archive|admin)\b/.test(href)))
    assert.ok(!markup(publicPage).includes('account-trigger'))
  })

  function unavailableDetail(html, target, back) {
    const visible = markup(html)
    assert.match(visible, /<meta\b(?=[^>]*name="robots")(?=[^>]*content="[^"]*\bnoindex\b)/i)
    assert.ok(visible.includes('这条资料目前不可用') && !visible.includes('library-view-count'))
    const controls = visible.match(/<section\b[^>]*class="library-reading"[^>]*>([\s\S]*?)<\/section>/)?.[1]
    assert.ok(controls && links(controls).includes(back), 'Missing no-script return link')
    assert.equal(controls.includes('登录后重试'), Boolean(target))
    const retries = links(controls).filter(href => href.startsWith('/login'))
    assert.deepEqual(retries, target ? ['/login?next=' + encodeURIComponent(target)] : [])
  }

  await t.test('受限和不存在的资料均不泄露内容，已登录用户不会被要求循环登录', async () => {
    for (const id of [note.id, 2147483647]) {
      const detailPath = '/library/' + id
      const paths = [detailPath, detailPath + '?from=' + encodeURIComponent(list)]
      for (const path of paths) {
        const html = await page(path)
        unavailableDetail(html, path, path === detailPath ? '/library' : list)
        assert.ok(!html.includes(note.title) && !html.includes(note.body))
      }
      const guest = await (await request(detailPath, { publicReading: true }, [404])).text()
      assert.ok(!guest.includes(note.title) && !guest.includes(note.body))
      if (!single) {
        const html = await page('/library?resource=' + id)
        assert.ok(markup(html).includes('这条资料目前不可用'))
        assert.ok(!html.includes(note.title) && !html.includes(note.body))
        const reader = markup(html).match(/<section[^>]*class="library-reader"[^>]*>([\s\S]*?)<\/section>/)?.[1]
        assert.ok(reader && !reader.includes('library-view-count'))
        assert.ok(!html.includes(`id="library-views-${id}"`))
        assert.ok(links(html).includes('/library'))
      }
    }
    unavailableDetail(await page('/library/2147483647', reader.token), null, '/library')
    for (const id of ['0', '2147483648', 'invalid']) await request('/library/' + id, {}, [404])
    await request(detail + '/edit', { token: reader.token }, [404])
    await request('/api/resources/' + note.id, {}, [401, 403, 404])
    assert.equal((await api('/api/resources/' + note.id, reader.token)).viewCount, 0)
  })

  await t.test('两场组会共用同一原件，详情和登录表单各自保留原来场次', async () => {
    const upload = new FormData()
    const title = '组内原件-' + suffix
    upload.set('_payload', JSON.stringify({ title, kind: 'file' }))
    upload.set('file', new File(['fixture'], suffix + '.txt', { type: 'text/plain' }))
    const { doc: file } = await api('/api/resources', editor.token, upload)
    await request('/api/resources/file/' + encodeURIComponent(file.filename), {}, [401, 403, 404])
    const filter = '/archive?view=meetings&q=' + suffix + '&start=2026-10-01&end=2026-10-02'
    const meetings = []
    for (const day of ['01', '02']) {
      const { doc } = await api('/api/archives', editor.token, {
        kind: 'meeting', title: suffix + '-' + day, date: '2026-10-' + day + 'T00:00:00Z', resources: [file.id],
      })
      meetings.push(doc.id)
    }
    const attachments = links(await page(filter, reader.token))
    for (const id of meetings) {
      const source = filter + '&record=' + id + '#record-' + id
      const target = '/library/' + file.id + '?from=' + encodeURIComponent(source)
      assert.ok(attachments.includes(target))
      assert.equal(backLink(await page(target, reader.token)), source)
      const guest = await page(target)
      unavailableDetail(guest, target, '/library')
      unavailableDetail(await page('/library/2147483647?from=' + encodeURIComponent(source), reader.token), null, source)
      assert.ok(!guest.includes(title) && !guest.includes(file.filename) && !guest.includes(file.originalName))
      const form = await page('/login?next=' + encodeURIComponent(target))
      assert.equal(loginForm(form).get('next'), target)
      assert.equal(backLink(form), '/library')
    }
  })

  // Submit the actual server-rendered form, including its generated action fields.
  async function signIn(path, html, secret, targets) {
    const data = loginForm(html)
    data.set('email', reader.email)
    data.set('password', secret)
    if (targets) {
      data.delete('next')
      for (const target of targets) data.append('next', target)
    }
    const response = await request(path, { data }, [303])
    const location = response.headers.get('location')
    assert.ok(location)
    const url = new URL(location, base)
    assert.equal(url.origin, base.origin)
    return { url, response }
  }

  await t.test('登录表单的返回与重试保留原筛选，成功后直接打开有权阅读的详情', async () => {
    const target = detail + '?from=' + encodeURIComponent(list)
    const path = '/login?next=' + encodeURIComponent(target)
    const form = await page(path)
    assert.equal(loginForm(form).get('next'), target)
    assert.equal(backLink(form), list)
    const { url: retry } = await signIn(path, form, randomUUID())
    assert.equal(retry.pathname, '/login')
    assert.equal(retry.searchParams.get('error'), 'credentials')
    assert.deepEqual(retry.searchParams.getAll('next'), [target])
    const second = await page(retry)
    assert.ok(markup(second).includes('登录失败'))
    assert.equal(backLink(second), list)
    const { url, response } = await signIn(retry, second, reader.password)
    assert.equal(url.href, new URL(target, base).href)
    const cookie = response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ')
    assert.ok(cookie)
    const html = await (await request(url, { cookie })).text()
    assert.ok(html.includes(note.body))
    assert.equal(backLink(html), list)
  })

  await t.test('直接登录、重复的查询参数及非文本或重复的表单目标统一回到资料', async () => {
    for (const [path, targets] of [
      ['/login'], ['/login?next=/guides&next=/archive'], ['/login', ['/guides', '/archive']],
      ['/login', [new File(['/guides'], 'next.txt')]],
    ]) {
      const { url } = await signIn(path, await page(path), reader.password, targets)
      assert.equal(url.href, new URL('/library', base).href)
    }
  })

  await t.test('原有指南、档案和两种资料入口使用规范的登录目标', async () => {
    for (const [target, cancel] of [
      ['/guides', '/guides'], ['/guides?q=paper&page=2', '/guides?q=paper&page=2'],
      ['/archive?view=meetings&page=2&record=15#record-15', '/'], [list + '&resource=' + note.id, list],
    ]) {
      const html = await page('/login?next=' + encodeURIComponent(target))
      assert.equal(loginForm(html).get('next'), target)
      assert.equal(backLink(html), cancel)
    }
    for (const target of [list, '/guides?q=paper&page=2']) {
      const logins = links(await page(target)).map(href => new URL(href, base)).filter(url => url.pathname === '/login')
      assert.ok(logins.length >= 2, target)
      for (const login of logins) assert.deepEqual(login.searchParams.getAll('next'), [target])
    }
  })
})
