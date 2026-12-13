'use server'

import config from '@payload-config'
import { login, logout } from '@payloadcms/next/auth'
import { redirect } from 'next/navigation'

import { resolveLoginTarget } from './destination'

export async function signIn(formData: FormData) {
  const requested = formData.getAll('next')
  const { destination, kind } = resolveLoginTarget(requested.length === 1 ? requested[0] : undefined)
  const failure = '/login?error=credentials' + (kind === 'direct' ? '' : '&next=' + encodeURIComponent(destination))
  const email = formData.get('email')
  const password = formData.get('password')

  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
    redirect(failure)
  }

  try {
    await login({ collection: 'users', config, email: email.trim(), password })
  } catch {
    redirect(failure)
  }

  redirect(destination)
}

export async function signOut() {
  let success = false
  try {
    const result = await logout({ config })
    success = result.success
  } catch {
    redirect('/login?error=logout')
  }

  redirect(success ? '/login' : '/login?error=logout')
}
