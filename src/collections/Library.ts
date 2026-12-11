import { randomUUID } from 'node:crypto'
import { extname, resolve } from 'node:path'
import { fileTypeFromBuffer } from 'file-type'
import { APIError, Forbidden, type CollectionConfig, type PayloadRequest } from 'payload'

import { libraryFileMimeTypes, libraryKinds, libraryTopics, maxLibraryFileBytes } from '../library/model'
import { lockResources, recordID, rejectArchiveReferences } from './archiveReferences'
import { canEdit, isAdmin } from './roles'

const publicResources = { visibility: { equals: 'public' } }

function invalid(message: string): never {
  throw new APIError(message, 400, null, true)
}

async function normalizeTopic(req: PayloadRequest, topicRef: unknown, legacyCode: unknown) {
  if (topicRef === undefined && legacyCode === undefined) return {}
  if (legacyCode != null && !libraryTopics.some((topic) => topic.value === legacyCode)) {
    invalid('请选择有效的科研主题。')
  }
  if (topicRef === null || (topicRef === undefined && legacyCode === null)) {
    if (legacyCode != null) invalid('新旧主题字段指向不同的主题。')
    return { topicRef: null, topic: null }
  }

  const { docs: [topic] } = await req.payload.find({
    collection: 'library-topics',
    req,
    overrideAccess: false,
    where: topicRef === undefined
      ? { legacyCode: { equals: legacyCode } }
      : { id: { equals: recordID(topicRef) } },
    depth: 0,
    limit: 1,
  })
  if (!topic) invalid('请选择有效的科研主题。')
  const mirror = topic.legacyCode ?? null
  if (legacyCode !== undefined && legacyCode !== mirror) {
    invalid('新旧主题字段指向不同的主题。')
  }
  return { topicRef: topic.id, topic: mirror }
}

function validateTextFile(data: Buffer) {
  const message = 'TXT、Markdown 和 CSV 附件须为 UTF-8 文本。'
  let decoded: string
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    invalid(message)
  }
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(decoded)) invalid(message)
}

export const Library: CollectionConfig = {
  slug: 'resources',
  labels: { singular: '馆藏条目', plural: '共享馆藏' },
  admin: { useAsTitle: 'title' },
  disableBulkEdit: true,
  disableDuplicate: true,
  access: {
    create: ({ req }) => Boolean(req.user),
    read: ({ req, isReadingStaticFile }) => req.user
      ? (isReadingStaticFile ? { kind: { equals: 'file' } } : true)
      : publicResources,
    update: ({ req }) => {
      if (isAdmin(req.user)) return true
      return req.user
        ? { author: { equals: req.user.id }, visibility: { equals: 'internal' } }
        : false
    },
    delete: ({ req }) => isAdmin(req.user),
  },
  hooks: {
    beforeOperation: [async ({ args, operation, req }) => {
      if (operation !== 'create' && operation !== 'update' && operation !== 'updateByID') return
      if (!req.user) throw new Forbidden(req.t)
      // Payload reports both update operations as "update" to collection hooks.
      const id = 'id' in args ? args.id : undefined
      if (operation !== 'create' && id == null) invalid('请逐条编辑馆藏。')

      const { title, body, kind, topic, topicRef, externalUrl, visibility } = args.data
      if (operation === 'create' && (kind === 'file' || req.file) && !canEdit(req.user)) {
        throw new Forbidden(req.t)
      }
      if (visibility !== undefined && visibility !== 'internal' && !isAdmin(req.user)) {
        throw new Forbidden(req.t)
      }
      if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
        invalid('请填写条目标题。')
      }
      const data: Record<string, unknown> = Object.fromEntries(
        Object.entries({ title: typeof title === 'string' ? title.trim() : title, body, kind, externalUrl, visibility })
          .filter(([, value]) => value !== undefined),
      )
      args.data = data

      const file = req.file
      if (operation !== 'create') {
        if (file) invalid('附件不可直接替换，请重新收录。')

        // Serialize member edits with admin visibility changes before Payload checks access.
        const resourceID = recordID(id)
        await lockResources(req, [resourceID])
        if (visibility === 'public') await rejectArchiveReferences(req, resourceID, true)
        Object.assign(data, await normalizeTopic(req, topicRef, topic))
        return
      }
      data.author = req.user.id
      Object.assign(data, await normalizeTopic(req, topicRef, topic))
      if (kind !== 'file') {
        if (file) invalid('只有附件条目可以上传文件。')
        return
      }
      if (!file?.data.length) invalid('请选择附件文件。')
      if (file.data.length > maxLibraryFileBytes) {
        throw new APIError('附件不能超过 20 MiB。', 413, null, true)
      }
      const originalName = file.name.split(/[\\/]/).at(-1) || ''
      const extension = extname(originalName).toLowerCase()
      const mimetype = libraryFileMimeTypes[extension]
      if (!mimetype) invalid('附件须为 PDF、PNG、JPEG、GIF、WebP、TXT、Markdown、CSV、DOCX 或 PPTX。')
      if (mimetype.startsWith('text/')) {
        validateTextFile(file.data)
      } else {
        const detected = await fileTypeFromBuffer(file.data).catch(() => undefined)
        if (detected?.mime !== mimetype) invalid('文件内容与扩展名不符。')
      }

      data.originalName = originalName
      req.file = { ...file, name: `${randomUUID()}${extension}`, mimetype }
      args.overwriteExistingFiles = false
    }],
    beforeDelete: [async ({ id, req }) => {
      const resourceID = recordID(id)
      await lockResources(req, [resourceID])
      await rejectArchiveReferences(req, resourceID)
    }],
    beforeValidate: [({ data, operation, originalDoc }) => {
      if (!data) return
      const kind = data.kind ?? originalDoc?.kind
      if (operation === 'update' && data.kind !== undefined && data.kind !== originalDoc.kind) {
        invalid('条目类型不可更改。')
      }
      const body = data.body !== undefined ? data.body : originalDoc?.body
      const link = data.externalUrl !== undefined ? data.externalUrl : originalDoc?.externalUrl
      if (kind === 'note' && (typeof body !== 'string' || !body.trim())) {
        invalid('请填写笔记正文。')
      }
      if (kind === 'link') {
        const url = typeof link === 'string' && /^https?:\/\//i.test(link.trim())
          ? URL.parse(link.trim())
          : null
        if (!url || url.username || url.password) invalid('请填写有效的 HTTP 或 HTTPS 链接。')
        data.externalUrl = url.href
      } else if (link) {
        invalid('只有链接条目可以填写网址。')
      }
      return data
    }],
  },
  upload: {
    staticDir: resolve(/* turbopackIgnore: true */ process.env.PRIVATE_UPLOAD_DIR || 'private-uploads', 'resources'),
    filesRequiredOnCreate: false,
    mimeTypes: [...new Set(Object.values(libraryFileMimeTypes))],
    pasteURL: false,
    bulkUpload: false,
    focalPoint: false,
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'private, no-store')
      headers.set('Content-Disposition', 'attachment')
      headers.set('X-Content-Type-Options', 'nosniff')
    },
  },
  fields: [
    { name: 'title', label: '标题', type: 'text', required: true, maxLength: 200 },
    {
      name: 'viewCount', label: '浏览次数', type: 'number', defaultValue: 0, required: true, min: 0,
      access: { create: () => false, update: () => false },
      admin: { readOnly: true },
    },
    { name: 'kind', label: '类型', type: 'select', required: true, options: [...libraryKinds] },
    { name: 'topicRef', label: '主题', type: 'relationship', relationTo: 'library-topics', index: true },
    { name: 'topic', type: 'select', options: [...libraryTopics], admin: { disabled: true } },
    { name: 'body', label: '正文', type: 'textarea' },
    { name: 'externalUrl', label: '网址', type: 'text', maxLength: 2048 },
    { name: 'author', label: '收录人', type: 'relationship', relationTo: 'users', index: true, admin: { readOnly: true } },
    { name: 'originalName', label: '原始文件名', type: 'text', admin: { readOnly: true } },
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
  ],
}
