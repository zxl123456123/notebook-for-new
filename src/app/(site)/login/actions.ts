'use server'

import config from '@payload-config'
import { login, logout } from '@payloadcms/next/auth'
import { redirect } from 'next/navigation'

import { loginDestination } from './destination'

export async function signIn(formData: FormData) {
  const requested = formData.get('next')
  const next = loginDestination(requested)
  const failure = '/login?error=credentials' + (requested ? '&next=' + encodeURIComponent(next) : '')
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

  redirect(next)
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
