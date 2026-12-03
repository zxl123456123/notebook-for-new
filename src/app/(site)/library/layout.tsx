import type { ReactNode } from 'react'
import { ToastHost } from '../components/save-toast'
import './library.css'

export default function LibraryLayout({ children }: { children: ReactNode }) {
  return <div className="library">{children}<ToastHost /></div>
}
