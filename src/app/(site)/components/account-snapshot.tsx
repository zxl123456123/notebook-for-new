import { randomUUID } from 'node:crypto'
import { cache } from 'react'
import { canEdit } from '@/collections/roles'
import { getSiteSession } from '../session'
import { isPublicReading } from '../site-entry'
import { AccountSync, type AccountView } from './account-context'

export const getAccountView = cache(async (): Promise<AccountView> => {
  const { user } = await getSiteSession()
  return user
    ? { status: 'signed', email: user.email, role: user.role, canManage: canEdit(user) }
    : { status: 'guest' }
})

// Shared layouts survive route changes. The committed page supplies the fresh view.
export async function AccountSnapshot() {
  if (await isPublicReading()) return null
  return <AccountSync view={await getAccountView()} renderId={randomUUID()} />
}
