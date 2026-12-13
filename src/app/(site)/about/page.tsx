import type { Metadata } from 'next'
import { AccountSnapshot } from '../components/account-snapshot'
import { getPublicResearchDirections, getPublicWorks, publishedResearchEnabled } from '../components/research-catalog'
import { ResearchShowcase } from '../components/research-showcase'
import './research-team.css'
import { ResearchDirections } from '../components/research-directions'
import { affiliation, facultyPage, getPublicTeam, publicUrl } from '../components/team-profile'
import { TeamWorks } from '../components/team-works'

export const metadata: Metadata = { title: '团队与研究' }

export default async function AboutPage() {
  const modern = publishedResearchEnabled()
  const [team, directions, papers] = await Promise.all([
    getPublicTeam(),
    modern ? getPublicResearchDirections() : [],
    modern ? getPublicWorks() : [],
  ])
  const chapters = modern
    ? [['people', '导师与成员'], ['research', '研究方向'], ['work', '论文目录']]
    : [['work', '代表作'], ['research', '研究方向'], ['people', '导师与成员']]
  return (
    <article className={modern ? 'team-about published-team' : 'team-about'} aria-labelledby="about-title">
      <AccountSnapshot />
      <header className="about-intro">
        <p className="about-affiliation">{affiliation}</p>
        <h1 id="about-title">团队与研究</h1>
        <p>{team.introduction}</p>
      </header>
      <div className="about-layout">
        <nav className="about-index" aria-label="本页章节">
          {chapters.map(([id, title]) => <a key={id} href={`#${id}`}>{title}</a>)}
        </nav>
        <div className="about-sections">
          {!modern && <><TeamWorks works={team.works} /><ResearchDirections /></>}
          <section className="about-people" id="people" aria-labelledby="people-title">
            <div className="editorial-heading"><h2 id="people-title">导师与成员</h2></div>
            <article className="mentor-profile" aria-labelledby="mentor-name">
              <div>
                <h3 id="mentor-name">堵威 <span lang="en">Wei Du</span></h3>
                <p className="mentor-role">指导教师 · 博士生导师、硕士生导师</p>
                <p className="mentor-affiliation">{affiliation}</p>
              </div>
              <a className="mentor-homepage" href={facultyPage}>学校教师主页 <span aria-hidden="true">↗</span></a>
              <p className="mentor-bio">2016 年于香港理工大学获博士学位。</p>
            </article>
            {team.people.map((person, index) => {
              const url = publicUrl(person.url)
              return (
                <div className="person-row" key={person.id ?? index}>
                  <div>{person.role && <p>{person.role}</p>}<h3>{person.name}</h3></div>
                  <div>{person.bio && <p>{person.bio}</p>}{url && <a className="text-link" href={url}>个人主页 <span aria-hidden="true">↗</span></a>}</div>
                </div>
              )
            })}
          </section>
          {modern && <>
            <section id="research" className="rs-about-directions" aria-labelledby="catalog-directions-title">
              <h2 id="catalog-directions-title">研究方向</h2>
              {directions.length > 0 ? (
                <div className="direction-spread">
                  {directions.map(direction => (
                    <article className="direction-note" data-tone={direction.tone} key={direction.id}>
                      {direction.question ? <>
                        <span className="category-chip">{direction.title}</span>
                        <h3>{direction.question}</h3>
                      </> : <h3>{direction.title}</h3>}
                      {direction.summary && <p>{direction.summary}</p>}
                    </article>
                  ))}
                </div>
              ) : <p>暂无已发布研究方向。</p>}
            </section>
            <ResearchShowcase directions={directions} papers={papers} />
          </>}
        </div>
      </div>
    </article>
  )
}
