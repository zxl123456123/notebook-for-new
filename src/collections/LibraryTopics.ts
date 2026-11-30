import { APIError, Forbidden, type CollectionConfig } from 'payload'

import { isAdmin } from './roles'

export const LibraryTopics: CollectionConfig = {
  slug: 'library-topics',
  labels: { singular: '科研主题', plural: '科研主题' },
  admin: { useAsTitle: 'name' },
  defaultSort: 'name',
  disableBulkEdit: true,
  disableDuplicate: true,
  access: {
    read: () => true,
    create: ({ req }) => isAdmin(req.user),
    update: ({ req }) => isAdmin(req.user),
    delete: () => false,
  },
  hooks: {
    beforeOperation: [({ args, operation, req }) => {
      if (operation !== 'create' && operation !== 'update' && operation !== 'updateByID') return
      if ('legacyCode' in args.data) throw new Forbidden(req.t)
    }],
  },
  fields: [
    {
      name: 'name',
      label: '主题名称',
      type: 'text',
      required: true,
      maxLength: 80,
      unique: true,
      hooks: {
        beforeValidate: [({ value }) => {
          if (typeof value !== 'string' || !value.trim()) {
            throw new APIError('请填写主题名称。', 400, null, true)
          }
          return value.trim()
        }],
      },
    },
    { name: 'legacyCode', type: 'text', unique: true, admin: { disabled: true } },
  ],
}
