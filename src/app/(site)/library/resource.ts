import { libraryKinds, libraryTopics } from '@/library/model'
import type { Resource, User } from '@/payload-types'
import { notFound, redirect } from 'next/navigation'
import { getSiteSession } from '../session'

export function topicLabel(value: Resource['topic']) {
  return libraryTopics.find((topic) => topic.value === value)?.label
}

export function kindLabel(value: Resource['kind']) {
  return libraryKinds.find((kind) => kind.value === value)?.label
}

export function canEditResource(resource: Resource, user: User | null) {
  const authorId = typeof resource.author === 'object' ? resource.author?.id : resource.author
  return Boolean(user && (user.role === 'admin' || (resource.visibility === 'internal' && authorId === user.id)))
}

export async function readResource(id: string, editing = false) {
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) notFound()

  const { payload, user } = await getSiteSession()
  if (editing && !user) redirect(`/login?next=${encodeURIComponent(`/library/${id}/edit`)}`)
  const { docs: [resource] } = await payload.find({
    collection: 'resources',
    where: { id: { equals: Number(id) } },
    overrideAccess: false,
    user,
    limit: 1,
    depth: 0,
  })

  if (!resource) notFound()
  return { resource, user }
}
