import type { PayloadRequest, Where } from 'payload'

export function isAdmin(user: PayloadRequest['user']) {
  return user?.role === 'admin'
}

export function canEdit(user: PayloadRequest['user']) {
  return user?.role === 'editor' || isAdmin(user)
}

export function publishedGuideFilter(user: PayloadRequest['user']): Where {
  return user
    ? { _status: { equals: 'published' } }
    : { and: [{ _status: { equals: 'published' } }, { visibility: { equals: 'public' } }] }
}
