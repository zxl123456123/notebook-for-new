import type { Metadata } from 'next'
import { AlumniAtlas } from './alumni-atlas'
import './atlas.css'

export const metadata: Metadata = { title: '毕业去向' }

export default function AlumniPage() {
  return <AlumniAtlas />
}
