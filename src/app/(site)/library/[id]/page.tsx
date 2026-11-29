import Markdown from 'react-markdown'
import { canEditResource, kindLabel, readResource, topicLabel } from '../resource'
import { returnToList } from '../return-link'

function fileSize(bytes?: number | null) {
  if (typeof bytes !== 'number') return ''
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 ** 2) return Math.round(bytes / 1024) + ' KiB'
  return (bytes / 1024 ** 2).toFixed(1) + ' MiB'
}

export default async function ResourcePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string | string[] }> }) {
  const { id } = await params
  const { resource, user } = await readResource(id)
  const back = returnToList((await searchParams).from)
  const website = resource.kind === 'link' && resource.externalUrl ? URL.parse(resource.externalUrl) : null

  return (
    <article className="library-reading">
      <a className="back-link" href={back}>{back.startsWith('/archive') ? '← 返回组内档案' : '← 返回科研资料'}</a>
      <h1>{resource.title}</h1>
      <div className="library-resource-meta">
        <span className="library-kind">{kindLabel(resource.kind)}</span>
        <span>{topicLabel(resource.topic)}</span>
        <span>{resource.visibility === 'internal' ? '组内' : '公开'}</span>
        {canEditResource(resource, user) && <a href={`/library/${id}/edit`}>编辑资源</a>}
      </div>
      {resource.body && (
        <div className="markdown">
          <Markdown skipHtml disallowedElements={['img']}>{resource.body}</Markdown>
        </div>
      )}
      {website && ['https:', 'http:'].includes(website.protocol) && (
        <p className="library-resource-action">{website.hostname} · <a href={website.href} rel="noreferrer">打开收藏的网址 ↗</a></p>
      )}
      {resource.kind === 'file' && resource.filename && (
        <p className="library-resource-action">
          <small>{[resource.filename.split('.').at(-1)?.toUpperCase(), fileSize(resource.filesize)].filter(Boolean).join(' · ')}</small><br />
          <a href={`/api/resources/file/${encodeURIComponent(resource.filename)}`} download={resource.originalName || true}>
            下载 {resource.originalName || resource.filename}
          </a>
        </p>
      )}
    </article>
  )
}
