'use server'

import { getSiteSession } from '../session'
import { canEditResource, findResource, readLibraryTopics, topicID } from './resource'
import { libraryHref, libraryID, libraryPageSize, librarySearchURL, libraryState, libraryWhere } from './search'

type SavedLocation = { status: 'ok'; href: string } | { status: 'unavailable' | 'retry' }

export async function locateSavedResource(id: number, source: string): Promise<SavedLocation> {
  const sourceURL = librarySearchURL(source)
  if (typeof id !== 'number' || !libraryID(String(id)) || !sourceURL) return { status: 'unavailable' }

  try {
    const session = await getSiteSession()
    if (!session.user) return { status: 'unavailable' }
    const resource = await findResource(session, id, libraryWhere({}))
    if (!resource || !canEditResource(resource, session.user)) return { status: 'unavailable' }
    const topics = await readLibraryTopics(session)
    const state = libraryState(Object.fromEntries(sourceURL.searchParams), topics)
    if (state.kind && state.kind !== resource.kind) state.kind = undefined
    if (state.topic && state.topic !== topicID(resource.topicRef)) state.topic = undefined
    if (state.q && !await findResource(session, id, libraryWhere({ q: state.q }))) state.q = undefined
    const { totalDocs } = await session.payload.count({
      collection: 'resources',
      user: session.user,
      overrideAccess: false,
      where: { and: [
        ...libraryWhere(state),
        { or: [
          { updatedAt: { greater_than: resource.updatedAt } },
          { and: [{ updatedAt: { equals: resource.updatedAt } }, { id: { greater_than: id } }] },
        ] },
      ] },
    })
    return {
      status: 'ok',
      href: libraryHref({
        ...state,
        page: Math.floor(totalDocs / libraryPageSize) + 1,
        resource: id,
        mode: undefined,
      }),
    }
  } catch {
    return { status: 'retry' }
  }
}
