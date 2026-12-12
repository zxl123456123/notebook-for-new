import config from '@payload-config'
import { cache } from 'react'
import { getPayload } from 'payload'
import { canEdit } from '@/collections/roles'
import type { ResearchDirection, ResearchWork } from '@/payload-types'
import { getSiteSession } from '../session'
import { publicUrl } from './team-profile'
import { publicationYear } from './publication-year'

export const publishedResearchEnabled = () => process.env.RESEARCH_SHOWCASE_MODE === 'published'

export type ShowcaseWork = {
  id: number
  title: string
  shortTitle: string
  summary: string
  year: string
  venue: string
  url?: string
  draftOnly: boolean
}

export type ShowcaseDirection = {
  id: number
  title: string
  summary: string
  question?: string
  tone: 'green' | 'blue' | 'purple' | 'amber' | 'teal' | 'slate'
  works: ShowcaseWork[]
}

const importedDirections = new Map<string, { tone: ShowcaseDirection['tone']; question: string }>([
  ['direction:evolution', { tone: 'green', question: '怎样逐代找到更好的解？' }],
  ['direction:scale', { tone: 'blue', question: '变量太多，哪些要一起求解？' }],
  ['direction:robustness', { tone: 'purple', question: '条件变了，哪个解仍然可靠？' }],
  ['direction:process', { tone: 'amber', question: '原油怎样排，汽油怎样调？' }],
])
const customTones = ['teal', 'slate'] as const

function toWork(row: ResearchWork, draftOnly = false): ShowcaseWork {
  return {
    id: row.id,
    title: row.title || '待填写题名',
    shortTitle: row.shortTitle?.trim() || row.title || '待填写题名',
    summary: row.summary?.trim() || '',
    year: String(row.year ?? ''),
    venue: row.venue?.trim() || '',
    url: draftOnly ? undefined : publicUrl(row.url),
    draftOnly,
  }
}

function workId(entry: NonNullable<ResearchDirection['entries']>[number]) {
  return typeof entry.work === 'object' ? entry.work?.id : entry.work
}

function toDirection(row: ResearchDirection, papers: Map<number, ShowcaseWork>): ShowcaseDirection {
  const presentation = importedDirections.get(row.sourceKey ?? '')
  const works = (row.entries || []).flatMap(entry => {
    const id = workId(entry)
    const work = id == null ? undefined : papers.get(id)
    return work ? [work] : []
  })
  return {
    id: row.id,
    title: row.title || '待命名方向',
    summary: row.summary || '',
    question: presentation?.question,
    tone: presentation?.tone ?? customTones[row.id % customTones.length],
    works,
  }
}

const publicQuery = {
  depth: 0,
  draft: false,
  overrideAccess: false,
  pagination: false,
  limit: 0,
  where: { _status: { equals: 'published' } },
} as const

const readPublicCatalog = cache(async () => {
  const payload = await getPayload({ config })
  const [directions, works] = await Promise.all([
    payload.find({ ...publicQuery, collection: 'research-directions', sort: ['sortOrder', 'id'] }),
    payload.find({ ...publicQuery, collection: 'research-works', sort: 'id' }),
  ])
  const papers = new Map(works.docs.map(row => [row.id, toWork(row)]))
  return { directions: directions.docs, papers }
})

export async function getPublicResearchDirections() {
  const { directions, papers } = await readPublicCatalog()
  return directions.map(row => toDirection(row, papers))
}

export async function getPublicWorks() {
  const { papers } = await readPublicCatalog()
  return [...papers.values()].sort((a, b) => publicationYear(b.year) - publicationYear(a.year) || a.id - b.id)
}

export async function getDirectionPreview(id: number) {
  const { payload, user } = await getSiteSession()
  if (!canEdit(user)) return null
  const draft = await payload.findByID({
    collection: 'research-directions', id, depth: 0, draft: true,
    overrideAccess: false, user, disableErrors: true,
  })
  if (!draft) return null
  const { directions, papers } = await readPublicCatalog()
  const previewPapers = new Map(papers)
  const missing = (draft.entries || []).map(workId).filter((key): key is number => key != null && !papers.has(key))
  if (missing.length) {
    const unpublished = await payload.find({
      collection: 'research-works', where: { id: { in: missing } }, pagination: false, limit: 0,
      depth: 0, draft: true, user, overrideAccess: false,
    })
    for (const paper of unpublished.docs) previewPapers.set(paper.id, toWork(paper, true))
  }
  return [...directions.filter(row => row.id !== id), draft]
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id)
    .map(row => toDirection(row, row.id === id ? previewPapers : papers))
}
