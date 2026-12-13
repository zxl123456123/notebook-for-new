import type { Metadata } from 'next'
import { AccountSnapshot } from '../components/account-snapshot'
import { AlumniAtlas } from './alumni-atlas'
import './atlas.css'

export const metadata: Metadata = { title: '毕业去向' }

export default function AlumniPage() {
  return <><AccountSnapshot /><AlumniAtlas /></>
}
