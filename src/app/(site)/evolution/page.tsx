import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AccountSnapshot } from '../components/account-snapshot'
import { FitnessReplay } from '../components/fitness-replay'
import { publishedResearchEnabled } from '../components/research-catalog'

export const metadata: Metadata = { title: '进化计算实验' }

export default function EvolutionPage() {
  if (!publishedResearchEnabled()) notFound()

  return (
    <article className="evolution-page" aria-labelledby="evolution-title">
      <AccountSnapshot />
      <header className="evolution-page-header">
        <Link href="/"><span aria-hidden="true">←</span> 返回首页</Link>
        <h1 id="evolution-title">进化计算实验</h1>
      </header>
      <FitnessReplay />
    </article>
  )
}
