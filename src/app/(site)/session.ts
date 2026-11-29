import config from '@payload-config'
import { headers } from 'next/headers'
import { getPayload } from 'payload'

export async function getSiteSession() {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers(), canSetHeaders: false })

  return { payload, user }
}
