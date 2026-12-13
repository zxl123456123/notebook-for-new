import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import test from 'node:test'
import { api, app, fixture } from './activity-helpers.mjs'

// Run against a disposable dual-column build with Playwright in PLAYWRIGHT_ROOT.
const { chromium } = createRequire(process.env.PLAYWRIGHT_ROOT + '/package.json')('playwright')

test('另一标签退出和换号只重验身份，旧页面不能替新账号阅读', async t => {
  const { credentials, query, id, admin } = await fixture(t)
  const other = { email: randomUUID() + '@example.invalid', password: randomUUID() }
  const { doc: member } = await api('/api/users', admin, { ...other, role: 'member' })
  await query('INSERT INTO recent_readers (user_id) VALUES ($1), ($2)', [id, member.id])
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const context = await browser.newContext({ baseURL: app.origin })
  context.setDefaultTimeout(10000)
  const login = await context.request.post('/api/users/login', { data: credentials })
  assert.ok(login.ok())
  const pages = []
  for (const visibility of ['public', 'internal']) {
    const { doc } = await api('/api/resources', admin, { title: randomUUID(), body: '测试正文', kind: 'note', visibility })
    for (const path of ['/library/' + doc.id, '/library?resource=' + doc.id]) {
      const page = await context.newPage()
      const readers = []
      page.on('request', request => {
        if (request.url().includes('/api/resource-views/')) readers.push(request.headers()['x-notebook-reader'])
      })
      await Promise.all([page.waitForResponse('**/api/resource-views/' + doc.id), page.goto(path)])
      pages.push({ page, readers, resource: doc.id })
    }
  }

  const tab = await context.newPage()
  await tab.goto('/login')
  await tab.locator('.login-page button').click()
  for (const { page } of pages) await page.locator('.member-link').waitFor()
  await tab.fill('#email', other.email)
  await tab.fill('#password', other.password)
  await tab.locator('.login-form button').click()
  await tab.waitForURL('/library')
  for (const { page } of pages) {
    await page.locator('.account-trigger').waitFor()
    await page.locator('.library-resource').waitFor()
    await page.waitForLoadState('networkidle')
  }
  const recent = () => query('SELECT resource_id FROM recent_reads WHERE user_id=$1', [member.id])
  assert.deepEqual(await recent(), [])
  for (const { readers } of pages) assert.deepEqual(readers, [String(id)])

  const { page, readers, resource } = pages[1]
  await page.locator('.library-types a[data-kind=note]').click()
  await page.waitForURL('**/library?kind=note')
  const visit = () => page.waitForResponse('**/api/resource-views/' + resource)
  await Promise.all([visit(), page.locator('#library-item-' + resource).click()])
  await Promise.all([visit(), page.reload()])
  assert.deepEqual(readers, [String(id), String(member.id), String(member.id)])
  assert.deepEqual(await recent(), [{ resource_id: resource }])
})
