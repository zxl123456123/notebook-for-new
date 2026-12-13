import Image from 'next/image'
import { AccountSnapshot } from './components/account-snapshot'
import Link from 'next/link'
import { FitnessCover } from './components/fitness-cover'
import { getPublicResearchDirections, getPublicWorks, publishedResearchEnabled } from './components/research-catalog'
import { RecentWorks } from './components/recent-works'
import './components/research-showcase.css'
import { ResearchDirections } from './components/research-directions'
import { ResearchIllustration } from './components/research-illustration'
import { affiliation, getPublicTeam } from './components/team-profile'
import { TeamWorks } from './components/team-works'
import { isPublicReading } from './site-entry'

const shortcuts = [
  { href: '/library', label: '科研资料', image: '/shelf-writing.webp' },
  { href: '/archive', label: '组内档案', image: '/shelf-lecture.webp' },
  { href: '/guides', label: '科研指南', image: '/shelf-topic.webp' },
]

export default async function HomePage() {
  if (publishedResearchEnabled()) {
    const [team, directions, papers] = await Promise.all([
      getPublicTeam(), getPublicResearchDirections(), getPublicWorks(),
    ])
    return <div className="published-home">
      <AccountSnapshot />
      <section className="research-intro" aria-labelledby="team-title">
        <div className="research-intro-copy">
          <p className="research-affiliation">{affiliation}</p>
          <h1 id="team-title" aria-label="堵威课题组">
            {Array.from('堵威课题组', (letter, index) => (
              <span key={letter} aria-hidden="true" style={{ animationDelay: `${index * 40}ms` }}>{letter}</span>
            ))}
          </h1>
          <p className="research-introduction">
            {team.introduction.split(/(?<=[，。！？；])/u).map((clause, index) => (
              <span key={index}>{clause}</span>
            ))}
          </p>
          <Link className="research-team-link" href="/about">认识课题组 <span aria-hidden="true">→</span></Link>
        </div>
        <FitnessCover />
      </section>
      <RecentWorks directions={directions} papers={papers.slice(0, 3)} />
    </div>
  }
  const [team, publicReading] = await Promise.all([getPublicTeam(), isPublicReading()])
  const resources = publicReading ? shortcuts.filter(item => item.href !== '/archive') : shortcuts
  return (
    <div className="team-home">
      <AccountSnapshot />
      <section className="team-hero" aria-labelledby="hero-title">
        <div className="team-hero-inner">
          <div className="team-hero-copy">
            <p className="hero-affiliation">{affiliation}</p>
            <h1 id="hero-title">堵威课题组</h1>
            <p className="hero-intro">{team.introduction}</p>
            <div className="hero-actions">
              <a className="button hero-primary" data-press="primary" href="#work">
                <span className="press-face">浏览代表作 <span aria-hidden="true">↓</span></span>
              </a>
              <a className="text-link" id="people" href="/about#people">导师与成员 <span aria-hidden="true">→</span></a>
            </div>
          </div>
          <ResearchIllustration />
        </div>
      </section>
      <div className="home-collections">
        <TeamWorks works={team.works} compact />
        <nav className="home-shortcuts" aria-labelledby="home-resources-title">
          <div className="editorial-heading"><h2 id="home-resources-title">{publicReading ? '科研资源' : '组内资源'}</h2></div>
          {resources.map(({ href, label, image }) => (
            <a key={href} href={href}>
              <Image src={image} alt="" width={64} height={64} />
              <span>{label}</span>
              <span className="shortcut-arrow" aria-hidden="true">→</span>
            </a>
          ))}
        </nav>
      </div>
      <ResearchDirections />
    </div>
  )
}
