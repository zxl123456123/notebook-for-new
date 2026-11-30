import type { Resource } from '@/payload-types'
import Link from 'next/link'
import Markdown from 'react-markdown'
import { kindLabel } from './resource'

function fileSize(bytes?: number | null) {
  if (typeof bytes !== 'number') return ''
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 ** 2) return Math.round(bytes / 1024) + ' KiB'
  return (bytes / 1024 ** 2).toFixed(1) + ' MiB'
}

export function ResourceReading({ resource, topic, editHref, standalone }: {
  resource: Resource
  topic?: string
  editHref?: string
  standalone?: boolean
}) {
  const website = resource.kind === 'link' && resource.externalUrl ? URL.parse(resource.externalUrl) : null
  const Heading = standalone ? 'h1' : 'h2'
  return (
    <article className="library-resource">
      <Heading>{resource.title}</Heading>
      <div className="library-resource-meta">
        <span className="library-kind">{kindLabel(resource.kind)}</span>
        {topic && <span>{topic}</span>}
        <span>{resource.visibility === 'internal' ? '组内' : '公开'}</span>
        {editHref && <Link href={editHref} prefetch={false} scroll={standalone}>编辑资源</Link>}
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
