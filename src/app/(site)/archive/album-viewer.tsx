'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

type Photo = { id: number; title: string; src: string }
type AlbumProps = { title: string; date: string; photos: Photo[] }

export function AlbumViewer({ title, date, photos }: AlbumProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cover = useRef<HTMLButtonElement>(null)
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

  function finishTransition() {
    delete document.documentElement.dataset.vt
    const coverImg = cover.current?.querySelector('img')
    if (coverImg instanceof HTMLImageElement) coverImg.style.removeProperty('view-transition-name')
    dialog.current?.querySelectorAll('img').forEach(img => {
      if (img instanceof HTMLImageElement) img.style.removeProperty('view-transition-name')
    })
    if (dialog.current) delete dialog.current.dataset.morph
  }

  function canMorph() {
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches && typeof document.startViewTransition === 'function'
  }

  function openAlbum() {
    const go = () => {
      setDirection(0)
      setCurrent(0)
      setClosing(false)
      setVisible(true)
    }
    const coverImg = cover.current?.querySelector('img')
    if (!canMorph() || !(coverImg instanceof HTMLImageElement)) {
      go()
      return
    }
    coverImg.style.viewTransitionName = 'album-shot'
    document.documentElement.dataset.vt = 'album'
    const transition = document.startViewTransition(() => {
      flushSync(go)
      const node = dialog.current
      if (node) node.dataset.morph = 'true'
      node?.showModal()
      coverImg.style.viewTransitionName = ''
      const shot = node?.querySelector('figure img')
      if (shot instanceof HTMLImageElement) shot.style.viewTransitionName = 'album-shot'
    })
    transition.finished.finally(() => finishTransition())
  }

  function closeDialog() {
    const node = dialog.current
    if (!node?.open || closing) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dialogImg = node.querySelector('figure img')
    const coverImg = cover.current?.querySelector('img')
    if (!reduce && typeof document.startViewTransition === 'function' && dialogImg instanceof HTMLImageElement && coverImg instanceof HTMLImageElement) {
      dialogImg.style.viewTransitionName = 'album-shot'
      document.documentElement.dataset.vt = 'album'
      if (node) node.dataset.morph = 'true'
      const transition = document.startViewTransition(() => {
        coverImg.style.viewTransitionName = 'album-shot'
        dialogImg.style.viewTransitionName = ''
        node.close()
      })
      transition.finished.finally(() => finishTransition())
      return
    }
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
    const timer = window.setTimeout(finish, 720)
    setClosing(true)
  }

  function step(delta: number) {
    setDirection(delta)
    setCurrent(value => (value + delta + photos.length) % photos.length)
  }

  if (!photo) return <div className="archive-empty-album">{caption}<p>相册目前没有照片。</p></div>

  return <>
    <button className="archive-album-cover" type="button" ref={cover} aria-label={'打开相册：' + title} onClick={openAlbum}>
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
