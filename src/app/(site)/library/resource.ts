import { libraryKinds } from '@/library/model'
import type { Resource, User } from '@/payload-types'
import { notFound, redirect } from 'next/navigation'
import type { Where } from 'payload'
import { getSiteSession } from '../session'
import { libraryID, type LibraryTopicOption } from './search'

type SiteSession = Awaited<ReturnType<typeof getSiteSession>>

export async function readLibraryTopics({ payload, user }: SiteSession): Promise<LibraryTopicOption[]> {
  const { docs } = await payload.find({
    collection: 'library-topics',
    select: { name: true, legacyCode: true },
    sort: ['name', 'id'],
    overrideAccess: false,
    user,
    pagination: false,
    depth: 0,
  })
  return docs
}

export function topicID(value: Resource['topicRef']) {
  return typeof value === 'object' ? value?.id : value ?? undefined
}

export function topicLabel(value: Resource['topicRef'], topics: LibraryTopicOption[]) {
  return topics.find(topic => topic.id === topicID(value))?.name
}

export function kindLabel(value: Resource['kind']) {
  return libraryKinds.find((kind) => kind.value === value)?.label
}

export function canEditResource(resource: Resource, user: User | null) {
  const authorId = typeof resource.author === 'object' ? resource.author?.id : resource.author
  return Boolean(user && (user.role === 'admin' || (resource.visibility === 'internal' && authorId === user.id)))
}

export async function findResource({ payload, user }: SiteSession, id: number, filters: Where[] = []): Promise<Resource | undefined> {
  const { docs: [resource] } = await payload.find({
    collection: 'resources',
    where: { and: [{ id: { equals: id } }, ...filters] },
    overrideAccess: false,
    user,
    limit: 1,
    depth: 0,
  })
  return resource
}

export async function readResource(id: string, editing = false) {
  const numberID = libraryID(id)
  if (!numberID) notFound()
  const session = await getSiteSession()
  if (editing && !session.user) redirect(`/login?next=${encodeURIComponent(`/library/${id}/edit`)}`)
  const resource = await findResource(session, numberID)
  return { resource, session }
}
