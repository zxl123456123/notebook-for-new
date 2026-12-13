import { notFound } from 'next/navigation'
import { loginHref } from '../../login/destination'
import { isPublicReading } from '../../site-entry'
import { AccountSnapshot } from '../../components/account-snapshot'
import { canEditResource, readLibraryTopics, readResource, topicLabel } from '../resource'
import { ResourceReading } from '../resource-reading'
import { resourceHref, returnToList } from '../return-link'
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
  const [publicReading, { from }] = await Promise.all([isPublicReading(), searchParams])
  if (!resource) {
    if (publicReading) notFound()
    // Render identical recovery controls even without JS. Never probe for existence.
    const source = returnToList(from)
    const back = !session.user && source.startsWith('/archive') ? '/library' : source
    return (
      <section className="library-reading">
        <meta name="robots" content="noindex" />
        <AccountSnapshot />
        <h1>这条资料目前不可用</h1>
        <p>请确认资料地址，或返回列表继续查阅。</p>
        <div className="catalog-empty-links">
          {!session.user && <a href={loginHref(resourceHref(Number(id), source))}>登录后重试</a>}
          <a href={back}>{back.startsWith('/archive') ? '返回组内档案' : '返回科研资料'}</a>
        </div>
      </section>
    )
  }
  const topics = await readLibraryTopics(session)
  const back = publicReading ? publicLibraryReturn(from, topics) : returnToList(from)
  return (
    <section className="library-reading">
      <AccountSnapshot />
      <a className="back-link" href={back}>{back.startsWith('/archive') ? '← 返回组内档案' : '← 返回科研资料'}</a>
      <ResourceReading resource={resource} readerID={session.user?.id} topic={topicLabel(resource.topicRef, topics)}
        allowFileDownload={!publicReading}
        editHref={!publicReading && canEditResource(resource, session.user) ? `/library/${id}/edit` : undefined} standalone recordView />
    </section>
  )
}
