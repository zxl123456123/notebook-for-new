import assert from 'node:assert/strict'
import test from 'node:test'

import { resourceHref, returnToList } from '../src/app/(site)/library/return-link.ts'
import { loginDestination, loginHref, resolveLoginTarget } from '../src/app/(site)/login/destination.ts'

const base = 'https://site.invalid'
const list = '/library?q=paper&topic=2&kind=note&page=2'
const direct = { kind: 'direct', destination: '/library', cancelHref: '/' }

function check(target, kind, cancelHref, destination = target) {
  assert.deepEqual(resolveLoginTarget(target), { kind, destination, cancelHref })
  assert.equal(loginDestination(target), destination)
  const url = new URL(loginHref(target), base)
  assert.equal(url.origin + url.pathname, base + '/login')
  assert.equal(url.hash, '')
  assert.deepEqual(url.searchParams.getAll('next'), [destination])
}

test('直接登录默认进入资料，显式指南和资料入口保留自己的返回地址', () => {
  for (const input of [undefined, null, '', '/', ['/guides', '/library'], new File([], 'next')]) {
    assert.deepEqual(resolveLoginTarget(input), direct)
    assert.equal(loginDestination(input), '/library')
  }
  check('/library', 'library', '/library')
  check('/guides', 'guides', '/guides')
  const guides = '/guides?' + new URLSearchParams({ q: '组会 + 论文', page: '2' })
  check(guides, 'guides', guides)
})

test('双栏只恢复已提交的选择，取消时保留筛选和页码', () => {
  check(list, 'library', list)
  for (const suffix of ['&resource=15', '&resource=15&mode=edit', '&mode=note', '&mode=link']) {
    check(list + suffix, 'library', list)
  }
  const legacy = '/library?topic=writing&kind=link&page=2'
  check(legacy + '&resource=2147483647', 'library', legacy)
  assert.equal(returnToList(list + '&resource=15&mode=edit'), list)
})

test('独立详情只保留一层列表来源，检索词中的保留字符不被重复解码', () => {
  const source = '/library?' + new URLSearchParams({ q: '论文 + %2F & #', page: '2' })
  const detail = '/library/15?from=' + encodeURIComponent(source)
  assert.equal(resourceHref(15, source), detail)
  check(detail, 'library', source)
  assert.equal(returnToList(new URL(detail, base).searchParams.get('from')), source)
  assert.equal(resourceHref(15, '/library'), '/library/15')
  for (const path of ['/library/15', '/library/15/edit', '/library/new', ...['note', 'link', 'file'].map(kind => '/library/new?kind=' + kind)]) {
    check(path, 'library', '/library')
  }
})

test('同一附件从不同场次打开可精确返回，登录取消不进入受限档案', () => {
  check('/archive', 'archive', '/')
  check('/archive?view=albums&page=3', 'archive', '/')
  for (const id of [31, 45]) {
    const source = '/archive?view=meetings&q=paper&start=2026-01-01&end=2026-12-31&page=2&record=' + id + '#record-' + id
    check(source, 'archive', '/')
    check('/library/15?from=' + encodeURIComponent(source), 'library', '/library')
    assert.equal(returnToList(source), source)
  }
})

test('登录页总长可以超过 2000，合法极限的中文档案来源仍可往返', () => {
  const source = '/archive?' + new URLSearchParams({
    view: 'meetings', q: '甲'.repeat(120), start: '2026-01-01', end: '2026-12-31', page: '99999', record: '2147483647',
  }) + '#record-2147483647'
  const detail = '/library/2147483647?from=' + encodeURIComponent(source)
  assert.ok(detail.length <= 2000 && loginHref(detail).length > 2000)
  check(detail, 'library', '/library')
  assert.equal(returnToList(source), source)
})

test('目标不合法时默认进入资料，拒绝未知键、歧义参数、错误路径和超限值', () => {
  for (const input of [
    'https://other.invalid/library', '//other.invalid/library', '/admin', '/login?next=/admin', '/library/1/../2',
    '/library/01', '/library/0/edit', '/library/2147483648', '/library?resource=2147483648', '/library?kind=file',
    '/library?topic=0', '/library?page=0', '/library?page=1000000', '/library?mode=other', '/library?q=%00',
    '/library?q=a&q=b', '/library?resource=1&resource=2', '/library?unknown=1', '/library/new?kind=file&kind=note',
    '/library/1#extra', '/library/1?next=/guides', '/library/1?from=/library&from=/archive',
    '/guides?x=1', '/guides?page=2&page=3', '/guides?q=' + 'a'.repeat(121), '/guides?q=paper#extra',
    '/archive?view=meetings&start=2026-02-30', '/archive?view=meetings&record=2#record-3',
    '/library/1?from=' + 'x'.repeat(2000),
  ]) assert.deepEqual(resolveLoginTarget(input), direct, input)
})

test('仅来源非法时仍可读合法详情，返回默认列表', () => {
  for (const source of [
    'https://other.invalid/library', '//other.invalid/archive', '/guides', '/library/3', '/library?from=/archive',
    '/library?q=one&q=two', '/library?page=2#record-3', '/library?resource=0', encodeURIComponent(list),
    '/archive?view=meetings&record=5#record-4', '/archive?view=albums&extra=1',
  ]) {
    assert.equal(returnToList(source), '/library', source)
    assert.equal(loginDestination('/library/15?from=' + encodeURIComponent(source)), '/library/15', source)
  }
  for (const source of [null, [list, '/archive'], '/library?q=' + 'x'.repeat(2000)]) {
    assert.equal(returnToList(source), '/library')
  }
})
