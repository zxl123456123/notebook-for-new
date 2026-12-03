'use client'

import { useRouter } from 'next/navigation'
import { useTransition, type FormEvent, type ReactNode } from 'react'

export function PendingSearchForm({ action, className, label = '搜索', children, ...rest }: {
  action: string
  className?: string
  label?: string
  children: ReactNode
  role?: string
  'aria-label'?: string
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new URLSearchParams()
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === 'string') data.append(key, value)
    }
    const query = data.toString()
    startTransition(() => {
      router.push(query ? `${action}?${query}` : action)
    })
  }

  return (
    <form action={action} method="get" className={className} data-pending={pending || undefined} onSubmit={onSubmit} {...rest}>
      {children}
      <button type="submit" aria-busy={pending || undefined} data-pending={pending || undefined}>
        {pending ? '搜索中…' : label}
      </button>
    </form>
  )
}
