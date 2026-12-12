import { headers } from 'next/headers'

// The public proxy supplies this flag for navigation only. Payload still controls access.
export async function isPublicReading(): Promise<boolean> {
  return (await headers()).has('x-notebook-public')
}
