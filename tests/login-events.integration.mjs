import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { api, fixture, form, request } from './activity-helpers.mjs'

test('成功登录使用认证事务，只为本人记录入口和时间', async t => {
  const { id, credentials, admin, token, query } = await fixture(t)
  const sources = async () => (await query('SELECT source FROM login_events WHERE user_id=$1 ORDER BY id', [id])).map(r => r.source)
  const login = '/api/users/login'
  const history = '/login/history'
  const page = async (suffix = '', as = token) => (await request(history + suffix, as)).text()

  await t.test('REST 与成员表单各一次，失败和令牌刷新不记', async () => {
    assert.deepEqual(await sources(), ['REST'])
    assert.ok(!(await request(login, null, { ...credentials, password: randomUUID() })).ok)
    assert.ok((await request('/api/users/refresh-token', token, {})).ok)
    assert.deepEqual(await sources(), ['REST'])
    const data = await form('/login')
    for (const [name, value] of Object.entries(credentials)) data.set(name, value)
    const response = await request('/login', null, data)
    assert.equal(response.status, 303)
    assert.ok(response.headers.has('set-cookie'))
    assert.deepEqual(await sources(), ['REST', 'local'])
    const html = await page()
    assert.ok(html.includes('成员登录') && html.includes('后台或接口'))
    assert.ok(!(await page('', null)).includes('后台或接口'))
    for (const url of ['/api/users/me', '/api/users/' + id + '?depth=2']) {
      assert.doesNotMatch(await (await request(url, admin)).text(), /login_events|recent_reads|logged_at|viewed_at/)
    }
  })

  await t.test('写入失败仍可认证，退出不写，认证事务回滚不留事件', async () => {
    await query(`ALTER TABLE login_events ADD CONSTRAINT test_login CHECK(user_id <> ${id}) NOT VALID`)
    try {
      const result = await api(login, null, credentials)
      assert.equal((await api('/api/users/me', result.token)).user.id, id)
      await api('/api/users/logout', result.token, {})
      assert.deepEqual(await sources(), ['REST', 'local'])
    } finally { await query('ALTER TABLE login_events DROP CONSTRAINT test_login') }

    const { getPayload } = await import('payload')
    const { default: config } = await import('../src/payload.config.ts')
    const payload = await getPayload({ config })
    try {
      const transactionID = await payload.db.beginTransaction()
      assert.ok(transactionID)
      try {
        await payload.login({ collection: 'users', data: credentials, req: { transactionID } })
        const { sql } = await import('@payloadcms/db-postgres')
        const inside = await payload.db.sessions[transactionID].db.execute(sql`SELECT id FROM login_events WHERE user_id=${id}`)
        assert.equal(inside.rows.length, 3)
      } finally { await payload.db.rollbackTransaction(transactionID) }
      assert.deepEqual(await sources(), ['REST', 'local'])
    } finally { await payload.destroy() }
  })

  await t.test('过期、上海时间、20 条分页和管理员本人范围', async () => {
    await query("UPDATE login_events SET logged_at=now()-interval '720 hours' WHERE user_id=$1", [id])
    assert.ok((await page()).includes('暂无登录记录'))
    await query("INSERT INTO login_events(user_id,logged_at,source) SELECT $1, date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' - interval '1 hour', 'REST' FROM generate_series(1,21)", [id])
    const html = await page()
    assert.equal((html.match(/<li>/g) ?? []).length, 20)
    assert.ok(html.includes('下一页') && html.includes('07:00:00'))
    assert.equal(((await page('?page=2')).match(/<li>/g) ?? []).length, 1)
    const ownHistory = await page('', admin)
    const spoofed = await page('?user=' + id, admin)
    const dates = html => [...html.matchAll(/<time dateTime="([^"]+)"/gi)].map(match => match[1])
    assert.ok(dates(ownHistory).length)
    assert.deepEqual(dates(spoofed), dates(ownHistory))
    assert.ok((await page('?page=3')).includes('本页没有更多记录'))
  })

  await t.test('重置密码不计入主动登录，账号删除级联', async () => {
    const reset = randomUUID()
    await query("UPDATE users SET reset_password_token=$1,reset_password_expiration=now()+interval '1 hour' WHERE id=$2", [reset, id])
    const before = await sources()
    const response = await request('/api/users/reset-password', null, { token: reset, password: randomUUID() })
    assert.equal(response.status, 200)
    assert.deepEqual(await sources(), before)
    await query('DELETE FROM users WHERE id=$1', [id])
    assert.deepEqual(await sources(), [])
  })
})
