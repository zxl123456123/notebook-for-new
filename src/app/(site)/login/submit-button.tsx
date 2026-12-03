'use client'

import { useFormStatus } from 'react-dom'

export function SubmitButton({ idle, pending }: { idle: string; pending: string }) {
  const status = useFormStatus()
  return (
    <button type="submit" aria-busy={status.pending || undefined} data-pending={status.pending || undefined}>
      {status.pending ? pending : idle}
    </button>
  )
}
