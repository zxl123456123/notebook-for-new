import type { Resource } from '@/payload-types'
import Link from 'next/link'
import Markdown from 'react-markdown'
import { kindLabel } from './resource'
import { ResourceViewCount } from './resource-view-count'

function fileSize(bytes?: number | null) {
  if (typeof bytes !== 'number') return ''
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 ** 2) return Math.round(bytes / 1024) + ' KiB'
  return (bytes / 1024 ** 2).toFixed(1) + ' MiB'
}

export function ResourceReading({ resource, topic, editHref, standalone, recordView, readerID, allowFileDownload = false }: {
  resource: Resource
  topic?: string
  editHref?: string
  standalone?: boolean
  readerID?: number
  recordView: boolean
  allowFileDownload?: boolean
}) {
  const website = resource.kind === 'link' && resource.externalUrl ? URL.parse(resource.externalUrl) : null
  const Heading = standalone ? 'h1' : 'h2'
  return (
    <article className="library-resource">
      <Heading>{resource.title}</Heading>
      <div className="library-resource-meta">
        <span className="library-kind" data-kind={resource.kind}>{kindLabel(resource.kind)}</span>
        {topic && <span>{topic}</span>}
        <span>{resource.visibility === 'internal' ? '组内' : '公开'}</span>
        <ResourceViewCount id={resource.id} initialCount={resource.viewCount ?? 0} record={recordView} readerID={readerID} />
        {editHref && <Link href={editHref} prefetch={false} scroll={standalone}>编辑资源</Link>}
      </div>
      {resource.body && (
        <div className="markdown">
          <Markdown skipHtml disallowedElements={['img']}>{resource.body}</Markdown>
        </div>
      )}
      {website && ['https:', 'http:'].includes(website.protocol) && (
        <a className="library-resource-action" href={website.href} rel="noreferrer">
          <span><strong>打开收藏的网址</strong><small>{website.hostname}</small></span>
          <span aria-hidden="true">↗</span>
        </a>
      )}
      {resource.kind === 'file' && !allowFileDownload && <p className="empty-note">当前入口无法下载原件。</p>}
      {resource.kind === 'file' && allowFileDownload && resource.filename && (
        <a className="library-resource-action" href={`/api/resources/file/${encodeURIComponent(resource.filename)}`}
          download={resource.originalName || true}>
          <span>
            <strong>下载 {resource.originalName || resource.filename}</strong>
            <small>{[resource.filename.split('.').at(-1)?.toUpperCase(), fileSize(resource.filesize)].filter(Boolean).join(' · ')}</small>
          </span>
          <span aria-hidden="true">↓</span>
        </a>
      )}
    </article>
  )
}
