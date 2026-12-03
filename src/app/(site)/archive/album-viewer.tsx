'use client'

import { useRef, useState } from 'react'

type Photo = { id: number; title: string; src: string }
type AlbumProps = { title: string; date: string; photos: Photo[] }

export function AlbumViewer({ title, date, photos }: AlbumProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState(0)
  const photo = photos[current]
  const caption = (
    <span className="archive-album-caption">
      <time dateTime={date}>{date.replaceAll('-', '.')}</time>
      <strong>{title}</strong>
      {photo && <span aria-hidden="true">↗</span>}
    </span>
  )
  if (!photo) return <div className="archive-empty-album">{caption}<p>相册目前没有照片。</p></div>

  function step(delta: number) {
    setCurrent(value => (value + delta + photos.length) % photos.length)
  }

  return <>
    <button className="archive-album-cover" type="button" aria-label={'打开相册：' + title} onClick={() => {
      setCurrent(0)
      setOpen(true)
      dialog.current?.showModal()
    }}>
      <span className="archive-album-art">
        <img src={'/archive/thumbnail/' + photos[0].id} alt="" loading="lazy" />
        <span>{photos.length} 张</span>
      </span>
      {caption}
    </button>
    <dialog className="album-dialog" ref={dialog} aria-label={title} onClose={() => setOpen(false)} onKeyDown={event => {
      if (event.key === 'ArrowRight') { event.preventDefault(); step(1) }
      if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1) }
    }}>
      <header><strong>{title}</strong><button type="button" onClick={() => dialog.current?.close()}>关闭</button></header>
      {open && <figure key={photo.id}>
        <img src={photo.src} alt={photo.title} />
        <figcaption>{photo.title}</figcaption>
      </figure>}
      <footer><button type="button" disabled={photos.length < 2} onClick={() => step(-1)}>上一张</button>
        <span aria-live="polite" aria-atomic="true">{current + 1} / {photos.length}</span>
        <button type="button" disabled={photos.length < 2} onClick={() => step(1)}>下一张</button></footer>
    </dialog>
  </>
}
