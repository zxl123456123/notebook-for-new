'use client'

import { useEffect, useRef, useState } from 'react'

type Photo = { id: number; title: string; src: string }
type AlbumProps = { title: string; date: string; photos: Photo[] }

export function AlbumViewer({ title, date, photos }: AlbumProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [visible, setVisible] = useState(false)
  const [closing, setClosing] = useState(false)
  const [current, setCurrent] = useState(0)
  const [direction, setDirection] = useState(0)
  const photo = photos[current]
  const caption = (
    <span className="archive-album-caption">
      <time dateTime={date}>{date.replaceAll('-', '.')}</time>
      <strong>{title}</strong>
      {photo && <span aria-hidden="true">↗</span>}
    </span>
  )

  useEffect(() => {
    const node = dialog.current
    if (visible && node && !node.open) node.showModal()
  }, [visible])

  function closeDialog() {
    const node = dialog.current
    if (!node?.open || closing) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      node.close()
      return
    }
    let settled = false
    const started = performance.now()
    const finish = () => {
      if (settled) return
      settled = true
      node.removeEventListener('transitionend', onEnd)
      window.clearTimeout(timer)
      if (node.open) node.close()
    }
    const onEnd = (event: TransitionEvent) => {
      if (event.target !== node || event.propertyName !== 'opacity' || event.pseudoElement) return
      if (node.dataset.closing !== 'true' || performance.now() - started < 50) return
      finish()
    }
    node.addEventListener('transitionend', onEnd)
    const timer = window.setTimeout(finish, 450)
    setClosing(true)
  }

  function step(delta: number) {
    setDirection(delta)
    setCurrent(value => (value + delta + photos.length) % photos.length)
  }

  if (!photo) return <div className="archive-empty-album">{caption}<p>相册目前没有照片。</p></div>

  return <>
    <button className="archive-album-cover" type="button" aria-label={'打开相册：' + title} onClick={() => {
      setDirection(0)
      setCurrent(0)
      setClosing(false)
      setVisible(true)
    }}>
      <span className="archive-album-art">
        <img src={'/archive/thumbnail/' + photos[0].id} alt="" loading="lazy" />
        <span>{photos.length} 张</span>
      </span>
      {caption}
    </button>
    <dialog className="album-dialog" ref={dialog} aria-label={title} data-closing={closing || undefined}
      onClose={() => { setVisible(false); setClosing(false) }}
      onCancel={event => { event.preventDefault(); closeDialog() }}
      onKeyDown={event => {
        if (event.key === 'ArrowRight') { event.preventDefault(); step(1) }
        if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1) }
      }}>
      <header><strong>{title}</strong><button type="button" onClick={closeDialog}>关闭</button></header>
      {visible && <figure key={photo.id} data-dir={direction > 0 ? 'next' : direction < 0 ? 'prev' : 'open'}>
        <img src={photo.src} alt={photo.title} />
        <figcaption>{photo.title}</figcaption>
      </figure>}
      <footer><button type="button" disabled={photos.length < 2} onClick={() => step(-1)}>上一张</button>
        <span aria-live="polite" aria-atomic="true">{current + 1} / {photos.length}</span>
        <button type="button" disabled={photos.length < 2} onClick={() => step(1)}>下一张</button></footer>
    </dialog>
  </>
}
