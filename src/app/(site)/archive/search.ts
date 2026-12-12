import type { Where } from 'payload'

type Query = Record<string, string | string[] | undefined>
type Meeting = {
  view: 'meetings'
  q: string
  start: string
  end: string
  page: number
  record?: number
}

type Album = { view: 'albums'; page: number }
type ValidArchiveState = (Album | Meeting) & { error?: never }
type ArchiveState = ValidArchiveState | (Meeting & { error: string })

const calendar = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', era: 'short',
})

function shanghaiDate(instant: Date) {
  const parts = Object.fromEntries(calendar.formatToParts(instant).map(part => [part.type, part.value]))
  const year = parts.era === 'BC' ? 0 : Number(parts.year)
  return { year, month: parts.month, day: parts.day }
}

export function archiveDay(instant: string) {
  const { year, month, day } = shanghaiDate(new Date(instant))
  return String(year).padStart(4, '0') + '-' + month + '-' + day
}

function validDate(day: string) {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const instant = new Date(day + 'T00:00:00Z')
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === day
}

// Find the first matching local calendar day, including historical offset changes.
function dateBoundary(date: string, after: boolean) {
  const target = Number(date.replaceAll('-', '')) + (after ? 1 : 0)
  const utc = Date.parse(date + 'T00:00:00Z')
  let low = utc - 2 * 86400000
  let high = utc + 2 * 86400000
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    const { year, month, day } = shanghaiDate(new Date(mid))
    if (year * 10000 + Number(month) * 100 + Number(day) < target) low = mid + 1
    else high = mid
  }
  return new Date(low).toISOString()
}

export function archiveState(params: Query): ArchiveState {
  const page = typeof params.page === 'string' && /^[1-9]\d{0,4}$/.test(params.page) ? Number(params.page) : 1
  if (params.view === 'albums') return { view: 'albums', page }

  const single = (value: Query[string]) => typeof value === 'string' ? value : ''
  // Keep the query identical to the value shown by a single-line search input.
  const q = single(params.q).replace(/[\0\r\n]/g, '').trim().slice(0, 120).replace(/[\uD800-\uDBFF]$/, '').trimEnd()
  const start = single(params.start)
  const end = single(params.end)
  const id = single(params.record)
  const record = /^[1-9]\d{0,9}$/.test(id) && Number(id) <= 2147483647 ? Number(id) : undefined
  const state: Meeting = { view: 'meetings', q, start, end, page, record }
  if ([params.q, params.start, params.end].some(Array.isArray)) {
    return { ...state, error: '筛选条件重复，请重新填写。' }
  }
  if ((start && !validDate(start)) || (end && !validDate(end))) {
    return { ...state, start: validDate(start) ? start : '', end: validDate(end) ? end : '', error: '请填写有效的日期。' }
  }
  // Shanghai midnight on this day falls in UTC year zero, which PostgreSQL rejects.
  if (start === '0001-01-01') return { ...state, error: '开始日期不能早于 0001 年 1 月 2 日。' }
  if (start && end && start > end) return { ...state, error: '开始日期不能晚于结束日期。' }
  return state
}

export function archiveWhere(state: ValidArchiveState): Where {
  if (state.view === 'albums') return { kind: { equals: 'album' } }
  const filters: Where[] = [{ kind: { equals: 'meeting' } }]
  if (state.q) {
    // The PostgreSQL adapter wraps contains arguments in an ILIKE pattern.
    const term = state.q.replace(/[\\%_]/g, '\\$&')
    filters.push({ or: [{ presenter: { contains: term } }, { title: { contains: term } }] })
  }
  if (state.start) filters.push({ date: { greater_than_equal: dateBoundary(state.start, false) } })
  if (state.end) filters.push({ date: { less_than: dateBoundary(state.end, true) } })
  return { and: filters }
}

export function archiveHref(state: ValidArchiveState) {
  const params = new URLSearchParams({ view: state.view })
  if (state.view === 'meetings') {
    if (state.q) params.set('q', state.q)
    if (state.start) params.set('start', state.start)
    if (state.end) params.set('end', state.end)
  }
  if (state.page > 1) params.set('page', String(state.page))
  const record = state.view === 'meetings' && state.record
  if (record) params.set('record', String(record))
  return '/archive?' + params + (record ? '#record-' + record : '')
}

export function archiveLoginDestination(value: string): string | null {
  if (/^\/archive(?:\?view=(?:albums|meetings)(?:&page=[1-9]\d{0,4})?)?$/.test(value)) return value
  if (!value.startsWith('/archive?') || value.length > 2000) return null
  const url = URL.parse(value, 'https://site.invalid')
  if (url?.origin !== 'https://site.invalid' || url.pathname !== '/archive') return null
  // Exact round-trip rejects duplicate and unknown keys, truncated values and mismatched anchors.
  const state = archiveState(Object.fromEntries(url.searchParams))
  return state.error === undefined && archiveHref(state) === value ? value : null
}
