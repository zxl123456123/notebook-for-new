import type { ReactNode } from 'react'
import './reading-surface.css'

export function ReadingSurface({ children, section }: { children: ReactNode; section: 'library' | 'guides' }) {
  return <div className={`reading-surface ${section}`}>{children}</div>
}
