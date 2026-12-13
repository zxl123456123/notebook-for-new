import { Forbidden, type CollectionConfig } from 'payload'

import { recordLogin } from '../activity/logins'
import { canEdit, isAdmin } from './roles'

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: '账号', plural: '账号' },
  auth: true,
  admin: { useAsTitle: 'email' },
  access: {
    admin: ({ req }) => canEdit(req.user),
    create: ({ req }) => isAdmin(req.user),
    read: ({ req }) => isAdmin(req.user) || (req.user ? { id: { equals: req.user.id } } : false),
    update: ({ req }) => isAdmin(req.user),
    delete: ({ req }) => isAdmin(req.user),
  },
  endpoints: [
    {
      path: '/first-register',
      method: 'post',
      handler: (req) => { throw new Forbidden(req.t) },
    },
  ],
  hooks: {
    afterOperation: [async ({ operation, req }) => {
      if (operation === 'login') await recordLogin(req)
    }],
    beforeOperation: [async ({ args, context, operation, overrideAccess, req }) => {
      if (operation !== 'create' || isAdmin(req.user)) return

      // The native first-user flow calls create with access overridden.
      if (!overrideAccess || context.bootstrapAdmin !== true || args.data.role !== 'admin') {
        throw new Forbidden(req.t)
      }
      if (await req.payload.db.findOne({ collection: 'users', req, where: {} })) {
        throw new Forbidden(req.t)
      }
    }],
  },
  fields: [
    {
      name: 'role',
      label: '角色',
      type: 'select',
      required: true,
      defaultValue: 'member',
      options: [
        { label: '成员', value: 'member' },
        { label: '编辑', value: 'editor' },
        { label: '管理员', value: 'admin' },
      ],
      access: {
        create: ({ req }) => isAdmin(req.user),
        update: ({ req }) => isAdmin(req.user),
      },
    },
  ],
}
