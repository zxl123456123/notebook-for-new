import type { ElementContent, Root } from 'hast'
import Markdown from 'react-markdown'

type Section = { id: string; title: string; level: number }

function headingText(node: ElementContent): string {
  if (node.type === 'text') return node.value
  if (node.type !== 'element') return ''
  return node.tagName === 'br' ? ' ' : node.children.map(headingText).join('')
}

export function GuideBody({ body, attachment }: { body: string; attachment: string | null | undefined }) {
  const sections: Section[] = []

  function markHeadings(node: ElementContent) {
    if (node.type !== 'element') return
    if (/^h[1-6]$/.test(node.tagName)) {
      const title = headingText(node).trim()
      if (title) {
        const id = 'guide-section-' + (sections.length + 1)
        node.properties.id = id
        sections.push({ id, title, level: Number(node.tagName[1]) })
      }
    } else {
      node.children.forEach(markHeadings)
    }
  }

  // The article renderer receives the same parsed headings as the document.
  function outlinePlugin() {
    return (tree: Root) => {
      const children = tree.children.filter(child => child.type !== 'doctype')
      children.forEach(markHeadings)
      tree.children = [{ type: 'element', tagName: 'article', properties: {}, children }]
    }
  }

  return (
    <Markdown skipHtml disallowedElements={['img']} rehypePlugins={[outlinePlugin]} components={{
      article: ({ children }) => (
        <div className={sections.length ? 'guide-reading-grid' : 'guide-reading-single'}>
          {sections.length > 0 && (
            <nav className="guide-toc" aria-label="本文目录">
              <h2>本文目录</h2>
              <ol>{sections.map(section => (
                <li key={section.id} className={section.level > 2 ? 'guide-subsection' : undefined}>
                  <a href={'#' + section.id}>{section.title}</a>
                </li>
              ))}</ol>
            </nav>
          )}
          <div className="guide-text">
            <div className="markdown">{children}</div>
            {attachment && (
              <section className="guide-attachment" aria-labelledby="attachments-title">
                <h2 id="attachments-title">附件</h2>
                <a href={'/api/media/file/' + encodeURIComponent(attachment)} download>下载 PDF <span aria-hidden="true">↓</span></a>
              </section>
            )}
          </div>
        </div>
      ),
    }}>{body}</Markdown>
  )
}
