import type { ReactNode } from 'react'
import { ReadingSurface } from '../components/reading-surface'
import './guides.css'

export default function GuidesLayout({ children }: { children: ReactNode }) {
  return <ReadingSurface section="guides">{children}</ReadingSurface>
}
