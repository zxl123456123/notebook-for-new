import type { Metadata } from 'next'
import { AccountSnapshot } from '../../components/account-snapshot'
import { notFound } from 'next/navigation'
import { getDirectionPreview, getPublicWorks } from '../../components/research-catalog'
import { ResearchHome } from '../../components/research-home'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: '研究方向预览', robots: { index: false, follow: false } }

export default async function ResearchPreview({ params }: { params: Promise<{ id: string }> }) {
  const { id: raw } = await params
  const id = Number(raw)
  if (!/^[1-9]\d*$/.test(raw) || !Number.isSafeInteger(id)) notFound()
  const directions = await getDirectionPreview(id)
  if (!directions) notFound()
  const papers = await getPublicWorks()
  const target = directions.find(direction => direction.id === id)
  return <>
    <AccountSnapshot />
    <p className="rs-preview-note">预览「{target?.title}」的已保存内容。其他方向展示当前公开版本。</p>
    <ResearchHome directions={directions} papers={papers} previewId={id} />
  </>
}
