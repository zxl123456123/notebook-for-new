import { ResearchShowcase, type ResearchShowcaseProps } from './research-showcase'

export function ResearchHome(props: ResearchShowcaseProps) {
  return <>
    <ResearchShowcase key={props.previewId} {...props} />
    <nav className="rs-links" aria-label="团队与组内资源">
      <a href="/about#work">完整成果目录</a>
      <a id="people" href="/about#people">导师与成员</a>
      <a href="/library">科研资料</a><a href="/archive">组内档案</a><a href="/guides">科研指南</a>
    </nav>
  </>
}
