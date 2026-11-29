'use client'

import { libraryFileAccept, libraryKinds, libraryTopics, maxLibraryFileBytes, type LibraryKind } from '@/library/model'
import type { Resource } from '@/payload-types'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'

type EditableResource = Pick<Resource, 'id' | 'body' | 'externalUrl' | 'kind' | 'originalName' | 'title' | 'topic' | 'visibility'>

export function ResourceForm({ resource, initialKind = 'note' }: { resource?: EditableResource; initialKind?: LibraryKind }) {
  const router = useRouter()
  const [kind, setKind] = useState<LibraryKind>(resource?.kind ?? initialKind)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return

    const fields = new FormData(event.currentTarget)
    const data = {
      kind,
      title: String(fields.get('title') ?? '').trim(),
      body: String(fields.get('body') ?? ''),
      topic: fields.get('topic'),
      ...(kind === 'link' ? { externalUrl: String(fields.get('externalUrl') ?? '').trim() } : {}),
    }

    if (!data.title || (kind === 'note' && !data.body.trim())) {
      setError('请填写标题和笔记正文。')
      return
    }
    if (data.externalUrl && !/^https?:\/\//i.test(data.externalUrl)) {
      setError('请输入以 http:// 或 https:// 开头的网址。')
      return
    }

    const upload = fields.get('file')
    const multipart = typeof upload === 'object' && upload !== null && upload.size > 0
    if (kind === 'file' && !resource && !multipart) {
      setError('请选择内容非空的文件。')
      return
    }
    if (multipart && upload.size > maxLibraryFileBytes) {
      setError('文件大小超出上传限制。')
      return
    }

    const requestBody = new FormData()
    if (multipart) {
      requestBody.set('_payload', JSON.stringify(data))
      requestBody.set('file', upload)
    }

    setError('')
    setBusy(true)
    let saved = false
    try {
      const response = await fetch(resource ? `/api/resources/${resource.id}` : '/api/resources', {
        method: resource ? 'PATCH' : 'POST',
        headers: multipart ? undefined : { 'Content-Type': 'application/json' },
        body: multipart ? requestBody : JSON.stringify(data),
      })
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setError('当前账号无法保存这条资源，请确认登录状态和编辑权限。')
        } else if (response.status === 413) {
          setError('文件大小超出上传限制。')
        } else if (response.status === 400 || response.status === 422) {
          setError('请检查必填内容、网址格式和所选文件。')
        } else {
          setError('暂时无法保存，请稍后重试。')
        }
        return
      }

      const result = await response.json()
      if (typeof result.doc?.id !== 'number') {
        setError('资源可能已保存，请在科研资料中确认。')
        return
      }
      saved = true
      router.replace(`/library/${result.doc.id}`)
      router.refresh()
    } catch {
      setError('连接中断，请先在科研资料中确认保存状态。')
    } finally {
      if (!saved) setBusy(false)
    }
  }

  return (
    <form className="library-form" method="post" onSubmit={save}>
      <p>可见范围 · {resource?.visibility === 'public' ? '公开' : '组内'}</p>
      <fieldset disabled={busy}>
        <div className="library-form-columns">
          <label>
            <span>资源类型</span>
            <select value={kind} disabled={Boolean(resource)} onChange={(event) => setKind(event.target.value as LibraryKind)}>
              {libraryKinds.map(({ label, value }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            <span>主题</span>
            <select name="topic" defaultValue={resource?.topic ?? ''} required>
              <option value="" disabled>选择主题</option>
              {libraryTopics.map(({ label, value }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        <label>
          <span>标题</span>
          <input name="title" maxLength={200} defaultValue={resource?.title ?? ''} required />
        </label>
        {kind === 'link' && (
          <label>
            <span>网址</span>
            <input type="url" name="externalUrl" defaultValue={resource?.externalUrl ?? ''} placeholder="https://" required />
          </label>
        )}
        {kind === 'file' && (resource
          ? <p className="library-current-file">已上传文件 · {resource.originalName ?? resource.title}</p>
          : (
            <label>
              <span>上传文件</span>
              <input type="file" name="file" accept={libraryFileAccept} aria-describedby="library-file-hint" required />
              <small id="library-file-hint">支持 PDF、图片、纯文本、Markdown、CSV、DOCX、PPTX，最大 {maxLibraryFileBytes / 1024 ** 2} MiB。</small>
            </label>
          )
        )}
        <label>
          <span>{kind === 'note' ? '正文' : '备注（可选）'}</span>
          <textarea name="body" rows={kind === 'note' ? 12 : 5} defaultValue={resource?.body ?? ''} required={kind === 'note'} aria-describedby="library-markdown-hint" />
        </label>
        <p id="library-markdown-hint" className="library-form-hint">支持 Markdown。</p>
        <button type="submit">{busy ? '正在保存…' : resource ? '保存修改' : '收录资源'}</button>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  )
}
