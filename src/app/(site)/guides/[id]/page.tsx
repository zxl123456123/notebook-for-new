import { notFound } from 'next/navigation'
import { AccountSnapshot } from '../../components/account-snapshot'
import { GuideBody } from '../guide-body'
import { guideHref, guideSearch, type GuideSearch } from '../search'
import { getSiteSession } from '../../session'

export default async function GuidePage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<GuideSearch>
}) {
  const { query, page } = guideSearch(await searchParams)
  const { id } = await params
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) notFound()

  const { payload, user } = await getSiteSession()
  const { docs: [guide] } = await payload.find({
    collection: 'guides',
    where: { id: { equals: Number(id) }, _status: { equals: 'published' } },
    draft: false,
    overrideAccess: false,
    user,
    limit: 1,
    depth: 1,
  })

  if (!guide) notFound()

  const media = guide.attachment
  const filename = typeof media === 'object' && media ? media.filename : null

  return (
    <article className="guide-reader">
      <AccountSnapshot />
      <a className="guide-back" href={guideHref(query, page)}>← 返回科研指南</a>
      <header className="guide-title">
        <h1>{guide.title}</h1>
        {guide.visibility === 'internal' && <small className="guide-scope">组内</small>}
      </header>
      <GuideBody body={guide.body} attachment={filename}/>
    </article>
  )
}
