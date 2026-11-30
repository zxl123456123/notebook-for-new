import { libraryKinds, libraryTopics } from '@/library/model'
import type { Where } from 'payload'

const siteOrigin = 'https://site.invalid'
export const libraryPageSize = 12
export const readableKinds = libraryKinds.filter(option => option.value !== 'file')

export type LibraryTopicOption = { id: number; name: string; legacyCode?: string | null }
export type LibrarySearch = Partial<Record<string, string | string[]>>
export type LibraryState = {
  q?: string
  topic?: number
  kind?: 'note' | 'link'
  page: number
  resource?: number
  mode?: 'note' | 'link' | 'edit'
}

export function libraryID(value: unknown) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,9}$/.test(value)) return undefined
  const id = Number(value)
  return id <= 2147483647 ? id : undefined
}

export function libraryState(params: LibrarySearch, topics: LibraryTopicOption[]): LibraryState {
  const q = typeof params.q === 'string' ? params.q.replaceAll('\0', '').trim().slice(0, 120) : undefined
  const topicID = libraryID(params.topic)
  const topic = params.topic
    ? topics.find(candidate => candidate.id === topicID || candidate.legacyCode === params.topic)?.id
    : undefined
  const kind = params.kind === 'note' || params.kind === 'link' ? params.kind : undefined
  const mode = params.mode === 'note' || params.mode === 'link' || params.mode === 'edit' ? params.mode : undefined
  const page = typeof params.page === 'string' && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1
  return { q, topic, kind, page, resource: libraryID(params.resource), mode }
}

export function libraryHref({ q, topic, kind, page, resource, mode }: LibraryState) {
  const params = new URLSearchParams()
  if (q) params.set('q', q)
  if (topic) params.set('topic', String(topic))
  if (kind) params.set('kind', kind)
  if (page > 1) params.set('page', String(page))
  if (resource) params.set('resource', String(resource))
  if (mode) params.set('mode', mode)
  return params.size ? '/library?' + params : '/library'
}

export function librarySearchURL(value: unknown) {
  if (typeof value !== 'string' || value.length > 2000 || !/^\/library(?:\?|$)/.test(value)) return null
  const url = URL.parse(value, siteOrigin)
  if (url?.origin !== siteOrigin || url.pathname !== '/library' || url.hash) return null
  const keys = new Set<string>()
  for (const [key, input] of url.searchParams) {
    if (keys.has(key)) return null
    keys.add(key)
    switch (key) {
      case 'q': if (input.length > 120 || input.includes('\0')) return null; break
      case 'kind': if (!['', 'note', 'link'].includes(input)) return null; break
      case 'topic': if (!libraryID(input) && !libraryTopics.some(topic => topic.value === input)) return null; break
      case 'page': if (!/^[1-9]\d{0,5}$/.test(input)) return null; break
      case 'resource': if (!libraryID(input)) return null; break
      case 'mode': if (!['note', 'link', 'edit'].includes(input)) return null; break
      default: return null
    }
  }
  return url
}

export function libraryWhere({ q, kind, topic }: Pick<LibraryState, 'q' | 'kind' | 'topic'>): Where[] {
  const filters: Where[] = [{ kind: kind ? { equals: kind } : { in: ['note', 'link'] } }]
  if (q) {
    // Payload wraps the term in a PostgreSQL ILIKE pattern.
    const term = q.replace(/[\\%_]/g, '\\$&')
    filters.push({ or: [{ title: { contains: term } }, { body: { contains: term } }] })
  }
  if (topic) filters.push({ topicRef: { equals: topic } })
  return filters
}
