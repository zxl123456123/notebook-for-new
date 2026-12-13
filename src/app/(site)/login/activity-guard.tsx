import type { ReactNode } from 'react'
import { isPublicReading } from '../site-entry'
import { getSiteSession } from '../session'
import { ActivityContent } from './activity-content'

export async function ActivityGuard({ children }: { children: ReactNode }) {
  const { user } = await getSiteSession()
  if (!user) return null
  const owner = user.id
  async function verifyAccount() {
    'use server'
    return !await isPublicReading() && (await getSiteSession()).user?.id === owner
  }
  return <ActivityContent verifyAccount={verifyAccount} key={owner}>{children}</ActivityContent>
}
