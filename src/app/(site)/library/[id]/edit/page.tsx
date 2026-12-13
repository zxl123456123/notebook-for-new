import type { Metadata } from 'next'
import { AccountSnapshot } from '../../../components/account-snapshot'
import { notFound } from 'next/navigation'
import { canEditResource, readLibraryTopics, readResource } from '../../resource'
import { ResourceForm } from '../../resource-form'

export const metadata: Metadata = { title: '编辑资源' }

export default async function EditResourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { resource, session } = await readResource(id, true)
  if (!resource || !canEditResource(resource, session.user)) notFound()

  const { body, externalUrl, kind, originalName, title, topicRef, visibility } = resource
  const topics = await readLibraryTopics(session)

  return (
    <section className="library-reading" aria-labelledby="resource-form-title">
      <AccountSnapshot />
      <a className="back-link" href={`/library/${id}`}>← 返回资源详情</a>
      <h1 id="resource-form-title">编辑资源</h1>
      <ResourceForm key={`${session.user?.id}:${resource.id}`} resource={{ id: resource.id, body, externalUrl, kind, originalName, title, topicRef, visibility }} topics={topics} />
    </section>
  )
}
