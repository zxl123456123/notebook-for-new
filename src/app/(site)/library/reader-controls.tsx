'use client'

import Link, { useLinkStatus } from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

function ReadingIndicator() {
  const { pending } = useLinkStatus()
  return <span className="library-row-arrow" data-pending={pending} aria-hidden="true">{pending ? '…' : '→'}</span>
}

export function ReaderLink({ id, href, current, labelledBy, standalone, children }: {
  id: number
  href: string
  current: boolean
  labelledBy: string
  standalone: boolean
  children: ReactNode
}) {
  return (
    <Link id={`library-item-${id}`} aria-labelledby={labelledBy} aria-describedby={`library-views-${id}`}
      aria-current={current ? 'page' : undefined}
      href={href} prefetch={false} scroll={standalone}>
      {children}
      <ReadingIndicator />
    </Link>
  )
}

export function ReaderFocus({ selected, open }: { selected?: number; open: boolean }) {
  const last = useRef({ selected, open })
  useEffect(() => {
    const previous = last.current
    last.current = { selected, open }
    if (!window.matchMedia('(max-width: 680px)').matches) return
    if (open && !previous.open) document.querySelector<HTMLAnchorElement>('.library-mobile-back')?.focus()
    if (!open && previous.open && previous.selected) document.getElementById(`library-item-${previous.selected}`)?.focus()
  }, [open, selected])
  return null
}

export function ReaderRetry() {
  const router = useRouter()
  return (
    <button className="library-button" data-press="primary" onClick={() => router.refresh()}>
      <span className="press-face">重试</span>
    </button>
  )
}

export function TopicDisclosure({ name, current, options, allHref }: {
  name: string
  current?: number
  options: { id: number; name: string; href: string }[]
  allHref: string
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  return (
    <div className="library-topic-disclosure" ref={container} onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.preventDefault()
        close()
      }
    }}>
      <button ref={trigger} className="library-topic-trigger" data-selected={current !== undefined}
        aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        {name} <span className="library-topic-chevron" aria-hidden="true" />
      </button>
      <div id={id} className="library-topic-expand" data-open={open} inert={!open}>
        <div className="library-topic-clip">
          <nav className="library-topic-menu" aria-label="按主题筛选">
            <Link href={allHref} scroll={false} prefetch={false} aria-current={!current ? 'page' : undefined} onClick={close}>全部主题</Link>
            {options.map(option => (
              <Link key={option.id} href={option.href} scroll={false} prefetch={false}
                aria-current={option.id === current ? 'page' : undefined} onClick={close}>{option.name}</Link>
            ))}
          </nav>
        </div>
      </div>
    </div>
  )
}
