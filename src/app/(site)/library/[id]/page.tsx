import { isPublicReading } from '../../site-entry'
import { canEditResource, readLibraryTopics, readResource, topicLabel } from '../resource'
import { ResourceReading } from '../resource-reading'
import { returnToList } from '../return-link'
import { libraryHref, librarySearchURL, libraryState, type LibraryTopicOption } from '../search'

function publicLibraryReturn(from: unknown, topics: LibraryTopicOption[]): string {
  const list = librarySearchURL(from)
  if (!list) return '/library'
  const { q, topic, kind, page } = libraryState(Object.fromEntries(list.searchParams), topics)
  return libraryHref({ q, topic, kind, page })
}

export default async function ResourcePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string | string[] }> }) {
  const { id } = await params
  const { resource, session } = await readResource(id)
  const [topics, publicReading, { from }] = await Promise.all([readLibraryTopics(session), isPublicReading(), searchParams])
  const back = publicReading ? publicLibraryReturn(from, topics) : returnToList(from)
  return (
    <section className="library-reading">
      <a className="back-link" href={back}>{back.startsWith('/archive') ? '← 返回组内档案' : '← 返回科研资料'}</a>
      <ResourceReading resource={resource} topic={topicLabel(resource.topicRef, topics)}
        allowFileDownload={!publicReading}
        editHref={!publicReading && canEditResource(resource, session.user) ? `/library/${id}/edit` : undefined} standalone recordView />
    </section>
  )
}
