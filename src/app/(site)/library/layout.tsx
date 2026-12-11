import type { ReactNode } from 'react'
import { ReadingSurface } from '../components/reading-surface'
import './library.css'

export default function LibraryLayout({ children }: { children: ReactNode }) {
  return <ReadingSurface section="library">{children}</ReadingSurface>
}
