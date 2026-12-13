import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { api, fixture, form, request } from './activity-helpers.mjs'

test('最近浏览仅由本人开启，按资料去重，并独立于累计计数', async t => {
  const { id, token, admin, query, pool } = await fixture(t)
  const path = '/login/recent'
  const titles = [randomUUID(), randomUUID()]
  const [a, b] = await Promise.all(titles.map(async title => (await api('/api/resources', token,
    { title, kind: 'note', body: '只在正文显示' })).doc.id))
  const visit = (item, headers) => request('/api/resource-views/' + item, token, null, { 'X-Notebook-Reader': String(id), ...headers })
  const ids = async () => (await query('SELECT resource_id FROM recent_reads WHERE user_id=$1 ORDER BY viewed_at DESC, resource_id DESC', [id])).map(r => r.resource_id)
  const change = async (action, as = token) => {
    const data = await form(path, token)
    if (typeof action === 'number') data.set('remove', String(action))
    else data.set('action', action)
    const res = await request(path, as, data)
    assert.equal(res.status, 303)
    assert.equal(new URL(res.headers.get('location'), res.url).pathname, as === token ? path : '/login')
  }
  const count = async () => (await api('/api/resources/' + a, token)).viewCount

  await t.test('默认关闭，跳过自动定位、错误身份、无权和已删除资料', async () => {
    assert.equal((await visit(a)).status, 200)
    assert.deepEqual(await ids(), [])
    assert.equal((await request('/api/resource-views/' + a, null, null)).status, 404)
    await change('enable')
    for (const headers of [{ 'X-Notebook-Auto-Open': '1' }, { 'X-Notebook-Reader': '0' }]) {
      assert.equal((await visit(a, headers)).status, 200)
    }
    await request('/api/resource-views/' + a, token, null)
    assert.equal((await visit(2147483647)).status, 404)
    assert.deepEqual(await ids(), [])
    assert.equal(await count(), 4)
  })

  await t.test('A/B/A、HTML 和代理隔离、旧表单换号、清空与单删', async () => {
    for (const item of [a, b, a]) await visit(item)
    assert.deepEqual(await ids(), [a, b])
    const own = await request(path, token)
    assert.match(own.headers.get('cache-control'), /private.*no-store/)
    const html = await own.text()
    assert.ok(html.includes(titles[0]) && !html.includes('只在正文显示'))
    for (const as of [admin, null]) {
      const other = await request(path + '?user=' + id, as)
      assert.ok(!(await other.text()).includes(titles[0]))
    }
    await change('clear', admin)
    assert.deepEqual(await ids(), [a, b])
    const before = await count()
    await change(a)
    assert.deepEqual(await ids(), [b])
    await change('clear')
    assert.deepEqual(await ids(), [])
    assert.equal(await count(), before)
  })

  await t.test('两路写入单独故障，另一事务照常提交', async () => {
    const before = await count()
    await query(`ALTER TABLE recent_reads ADD CONSTRAINT test_personal CHECK(user_id <> ${id}) NOT VALID`)
    try {
      assert.equal((await (await visit(a)).json()).viewCount, before + 1)
      assert.deepEqual(await ids(), [])
    } finally { await query('ALTER TABLE recent_reads DROP CONSTRAINT test_personal') }
    await query(`ALTER TABLE resources ADD CONSTRAINT test_count CHECK(id <> ${a}) NOT VALID`)
    try {
      assert.equal((await visit(a)).status, 503)
      assert.deepEqual(await ids(), [a])
    } finally { await query('ALTER TABLE resources DROP CONSTRAINT test_count') }
    assert.equal(await count(), before + 1)
  })

  await t.test('在途旧写入不能覆盖清空，移除 A 不丢失 B', async () => {
    const lock = await pool.connect()
    try {
      for (const action of ['clear', a, 'disable']) {
        await lock.query('BEGIN')
        await lock.query('SELECT pg_advisory_xact_lock($1,$2)', [id, a])
        const slow = visit(a)
        for (let attempt = 0; ; attempt++) {
          if ((await query("SELECT 1 FROM pg_locks WHERE locktype='advisory' AND classid=$1 AND objid=$2 AND NOT granted", [id, a])).length) break
          assert.ok(attempt < 100)
          await new Promise(resolve => setTimeout(resolve, 10))
        }
        const pending = change(action)
        if (action === a) await visit(b)
        else {
          await pending
          if (action === 'disable') await change('enable')
        }
        await lock.query('COMMIT')
        await Promise.all([pending, slow])
        assert.deepEqual(await ids(), action === a ? [b] : [])
      }
    } finally {
      await lock.query('ROLLBACK')
      lock.release()
    }
  })

  await t.test('51 条并发写入、稳定顺序、过期、资料删除、关闭级联', async () => {
    const items = await query("INSERT INTO resources(kind,title,body,visibility) SELECT 'note',$1||i,'test','internal' FROM generate_series(1,51) i RETURNING id", [randomUUID()])
    const responses = await Promise.all(items.map(row => visit(row.id)))
    assert.ok(responses.every(r => r.ok))
    const saved = await ids()
    assert.equal(saved.length, 50)
    await query("UPDATE recent_reads SET viewed_at=now()-interval '720 hours' WHERE user_id=$1 AND resource_id=$2", [id, saved[0]])
    const html = await (await request(path, token)).text()
    assert.equal((html.match(/<li>/g) ?? []).length, 49)
    assert.ok(!html.includes(`href="/library/${saved[0]}"`))
    await query('DELETE FROM resources WHERE id=$1', [saved[1]])
    assert.ok(!(await ids()).includes(saved[1]))
    await change('disable')
    await visit(b)
    assert.deepEqual(await ids(), [])
    assert.deepEqual(await query('SELECT 1 FROM recent_readers WHERE user_id=$1', [id]), [])
  })
})
