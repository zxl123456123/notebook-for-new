import { canEditResource, readLibraryTopics, readResource, topicLabel } from '../resource'
import { ResourceReading } from '../resource-reading'
import { returnToList } from '../return-link'

export default async function ResourcePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string | string[] }> }) {
  const { id } = await params
  const { resource, session } = await readResource(id)
  const topics = await readLibraryTopics(session)
  const back = returnToList((await searchParams).from)
  return (
    <section className="library-reading">
      <a className="back-link" href={back}>{back.startsWith('/archive') ? '← 返回组内档案' : '← 返回科研资料'}</a>
      <ResourceReading resource={resource} topic={topicLabel(resource.topicRef, topics)}
        editHref={canEditResource(resource, session.user) ? `/library/${id}/edit` : undefined} standalone recordView />
    </section>
  )
}
