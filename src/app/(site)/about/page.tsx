import type { Metadata } from 'next'
import { getPublicResearchDirections, getPublicWorks, publishedResearchEnabled } from '../components/research-catalog'
import '../components/research-showcase.css'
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
  const directionNames = new Map<number, string[]>()
  for (const direction of directions) {
    for (const work of direction.works) {
      directionNames.set(work.id, [...(directionNames.get(work.id) || []), direction.title])
    }
  }
  return (
    <article className="team-about" aria-labelledby="about-title">
      <header className="about-intro">
        <p className="about-affiliation">{affiliation}</p>
        <h1 id="about-title">团队与研究</h1>
        <p>{team.introduction}</p>
      </header>
      <div className="about-layout">
        <nav className="about-index" aria-label="本页章节">
          <a href="#work">代表作</a>
          <a href="#research">研究方向</a>
          <a href="#people">导师与成员</a>
        </nav>
        <div className="about-sections">
          {modern ? <>
            <section id="work" aria-labelledby="catalog-title">
              <div className="rs-directory-head"><h2 id="catalog-title">代表作</h2><span>{papers.length} 项成果</span></div>
              {papers.length ? <ol className="rs-catalog">{papers.map(paper => (
                <li key={paper.id}>
                  <small>{[paper.year, paper.venue, ...(directionNames.get(paper.id) || [])].filter(Boolean).join(' · ')}</small>
                  <p>{paper.url ? <a href={paper.url} dir="auto">{paper.title}</a> : paper.title}</p>
                  {paper.summary && <p>{paper.summary}</p>}
                </li>
              ))}</ol> : <p>暂无已发布成果。</p>}
            </section>
            <section id="research" className="rs-about-directions" aria-labelledby="catalog-directions-title">
              <h2 id="catalog-directions-title">研究方向</h2>
              {directions.map(direction => <p key={direction.id}><b>{direction.title}</b>　{direction.summary}</p>)}
            </section>
          </> : <><TeamWorks works={team.works} /><ResearchDirections /></>}
          <section className="about-people" id="people" aria-labelledby="people-title">
            <div className="editorial-heading"><h2 id="people-title">导师与成员</h2></div>
            <div className="person-row">
              <div><p>指导教师</p><h3>堵威 <span lang="en">Wei Du</span></h3></div>
              <div>
                <p>华东理工大学博士生导师、硕士生导师。2016 年于香港理工大学获博士学位。</p>
                <a className="text-link" href={facultyPage}>学校教师主页 <span aria-hidden="true">↗</span></a>
              </div>
            </div>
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
        </div>
      </div>
    </article>
  )
}
