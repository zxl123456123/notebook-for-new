import { Forbidden, type CollectionConfig } from 'payload'

import { claimAttachment } from './Media'
import { canEdit, isAdmin, publishedGuideFilter } from './roles'

export const Guides: CollectionConfig = {
  slug: 'guides',
  labels: { singular: '指南', plural: '指南' },
  admin: { useAsTitle: 'title' },
  versions: { drafts: { validate: true } },
  access: {
    create: ({ req }) => canEdit(req.user),
    read: ({ req }) => canEdit(req.user) || publishedGuideFilter(req.user),
    readVersions: ({ req }) => canEdit(req.user),
    // Payload's admin separately probes update permission with published status.
    update: ({ data, req }) => isAdmin(req.user) || (canEdit(req.user) && data?._status !== 'published'),
    delete: ({ req }) => isAdmin(req.user),
  },
  hooks: {
    beforeOperation: [({ args, operation, overrideAccess, req }) => {
      if (overrideAccess || isAdmin(req.user)) return

      if (operation === 'read' || operation === 'find' || operation === 'findByID') {
        if (!canEdit(req.user)) args.draft = false
      }
      if (operation === 'restoreVersion') throw new Forbidden(req.t)

      if ((operation === 'create' || operation === 'update' || operation === 'updateByID') && canEdit(req.user)) {
        if (args.data?._status === 'published' || (operation !== 'create' && args.draft !== true)) {
          throw new Forbidden(req.t)
        }
        args.draft = true
      }
    }],
    beforeChange: [async ({ data, operation, originalDoc, req }) => {
      if (operation === 'update' && data.attachment != null) {
        await claimAttachment({ attachment: data.attachment, guideID: originalDoc.id, req })
      }
      return data
    }],
    afterChange: [async ({ data, doc, operation, req }) => {
      if (operation === 'create' && data.attachment != null) {
        await claimAttachment({ attachment: data.attachment, guideID: doc.id, req })
      }
      return doc
    }],
  },
  fields: [
    { name: 'title', label: '标题', type: 'text', required: true, maxLength: 200 },
    {
      name: 'body',
      label: '正文',
      type: 'textarea',
      required: true,
      admin: { description: '使用 Markdown 编写。' },
    },
    {
      name: 'visibility',
      label: '可见性',
      type: 'select',
      required: true,
      defaultValue: 'internal',
      options: [
        { label: '组内', value: 'internal' },
        { label: '公开', value: 'public' },
      ],
    },
    { name: 'attachment', label: 'PDF 附件', type: 'upload', relationTo: 'media', index: true },
  ],
}
