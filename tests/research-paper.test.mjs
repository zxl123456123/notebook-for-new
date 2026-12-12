import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { filterPapers, paperDoi } from '../src/app/(site)/components/research-paper.ts'
import { ResearchPaperTable } from '../src/app/(site)/components/research-paper-table.tsx'

const first = {
  id: 3, title: 'Robust Optimization for Order Scheduling', shortTitle: '订单调度',
  summary: '对决策变量分类。', year: '2024', venue: 'Fixture Journal',
  url: 'https://doi.org/10.1109/TII.2018.2836189', draftOnly: false,
}
const second = {
  ...first, id: 1, title: 'Gasoline [Blending] Scheduling', shortTitle: '汽油调合调度',
  summary: '将偏好预测用于调度。', url: 'https://example.org/article',
}
const papers = [first, second]

test('all words must match one paper, irrespective of order, whitespace or case', () => {
  assert.deepEqual(filterPapers(papers, '  scHEDULING\t ROBUST  '), [first])
  assert.deepEqual(filterPapers(papers, '  预测　调合  GASOLINE  '), [second])
  assert.deepEqual(filterPapers(papers, '鲁棒'), [])
  assert.deepEqual(filterPapers(papers, 'robust 调合'), [])
  assert.deepEqual(filterPapers(papers, 'scheduling订单'), [])
  assert.deepEqual(filterPapers(papers, '[blend'), [second])
  assert.deepEqual(filterPapers(papers, '.*'), [])
})

test('filtering preserves source order, accepts blank summaries and ignores unrelated metadata', () => {
  const rows = [first, { ...second, summary: '' }]
  assert.deepEqual(filterPapers(rows, ' \t \n'), rows)
  assert.deepEqual(filterPapers(rows, '调度'), rows)
  assert.deepEqual(filterPapers(rows, ' scheduling '), rows)
  for (const term of ['2024', 'journal', '10.1109', 'example.org']) {
    assert.deepEqual(filterPapers(rows, term), [])
  }
})

test('extracts only the decoded identifier, preserving case and nested suffixes', () => {
  assert.equal(paperDoi(first.url), '10.1109/TII.2018.2836189')
  assert.equal(paperDoi('http://DX.doi.org/10.1234/aB%2Fc/d%3F%23%252F?x=1#f'), '10.1234/aB/c/d?#%2F')
  assert.equal(paperDoi('https://doi.org/10.1021/acs.iecr.0c05416'), '10.1021/acs.iecr.0c05416')
})

test('rejects ordinary links, credentials, malformed identifiers and invalid escapes', () => {
  for (const url of [
    undefined, '', '10.1234/a', 'https://doi.org.example/10.1234/a', 'https://journal.example/10.1234/a',
    'https://user@doi.org/10.1234/a', 'ftp://doi.org/10.1234/a', 'https://doi.org/?doi=10.1234/a',
    ...['10./a', '10.1234/', '11.1234/a', '10.a/b', '10.1234/a%00', '10.1234/%zz', '10.1234/a%20b'].map(path => 'https://doi.org/' + path),
  ]) assert.equal(paperDoi(url), undefined, String(url))
})

function table(work, formalTitle = true) {
  return renderToStaticMarkup(createElement(ResearchPaperTable, { papers: [work], caption: '论文', formalTitle }))
}

test('one row keeps the original link, with summary and DOI independently conditional', () => {
  const html = table(first)
  assert.equal((html.match(/<tbody><tr>/g) ?? []).length, 1)
  assert.ok(html.includes('href="' + first.url + '"') && html.includes(first.summary))
  assert.doesNotMatch(html, /target="_blank"/)
  const noSummary = table({ ...first, summary: '' })
  assert.doesNotMatch(noSummary, /<details/)
  assert.match(noSummary, /复制 DOI/)
  const ordinary = table(second)
  assert.match(ordinary, /<details/)
  assert.ok(ordinary.includes(second.summary) && ordinary.includes(second.url))
  assert.doesNotMatch(ordinary, /复制 DOI/)
})

test('preview keeps the short title and no catalog actions, with no draft link', () => {
  const preview = table(first, false)
  assert.ok(preview.includes(first.shortTitle))
  assert.match(preview, /target="_blank"/)
  assert.doesNotMatch(preview, /<details|复制 DOI/)
  const draft = table({ ...first, draftOnly: true }, false)
  assert.match(draft, /待发布/)
  assert.doesNotMatch(draft, /<a |<details|复制 DOI|doi\.org/)
})
