import { libraryKinds } from '@/library/model'
import type { Metadata } from 'next'
import { AccountSnapshot } from '../../components/account-snapshot'
import { redirect } from 'next/navigation'
import { getSiteSession } from '../../session'
import { readLibraryTopics } from '../resource'
import { ResourceForm } from '../resource-form'

export const metadata: Metadata = { title: '收录资源' }

export default async function NewResourcePage({ searchParams }: { searchParams: Promise<{ kind?: string | string[] }> }) {
  const params = await searchParams
  const kind = libraryKinds.find((option) => option.value === params.kind)?.value
  const next = kind ? `/library/new?kind=${kind}` : '/library/new'
  const session = await getSiteSession()
  const { user } = session
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`)
  if (kind === 'file') redirect(user.role === 'editor' || user.role === 'admin' ? '/admin/collections/resources/create' : '/archive')
  const topics = await readLibraryTopics(session)

  return (
    <section className="library-reading" aria-labelledby="resource-form-title">
      <AccountSnapshot />
      <a className="back-link" href="/library">← 返回科研资料</a>
      <h1 id="resource-form-title">收录资源</h1>
      <ResourceForm key={`${user.id}:${kind ?? 'new'}`} initialKind={kind} topics={topics} />
    </section>
  )
}
