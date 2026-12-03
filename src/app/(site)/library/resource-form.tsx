'use client'

import type { Resource } from '@/payload-types'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent } from 'react'
import { showToast } from '../components/save-toast'
import { locateSavedResource } from './actions'
import { readableKinds, type LibraryTopicOption } from './search'

type EditableResource = Pick<Resource, 'id' | 'body' | 'externalUrl' | 'kind' | 'originalName' | 'title' | 'topicRef' | 'visibility'>

export function ResourceForm({ resource, initialKind, topics, source }: {
  resource?: EditableResource
  initialKind?: 'note' | 'link'
  topics: LibraryTopicOption[]
  source?: string
}) {
  const router = useRouter()
  const [kind, setKind] = useState(resource?.kind ?? initialKind ?? 'note')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState<string[]>([])
  const [savedID, setSavedID] = useState<number>()
  const inProgress = useRef(false)
  const selectedTopic = typeof resource?.topicRef === 'object' ? resource.topicRef?.id : resource?.topicRef

  async function openSaved(id: number) {
    if (!source) {
      router.replace(`/library/${id}`)
      router.refresh()
      return
    }
    try {
      const next = await locateSavedResource(id, source)
      if (next.status === 'ok') {
        router.replace(next.href, { scroll: false })
        return
      }
    } catch {
      // The save succeeded even if follow-up navigation failed.
    }
    setError('资料已保存，列表暂未定位到该条目。')
  }

  async function retryLocation() {
    if (!savedID || inProgress.current) return
    inProgress.current = true
    setBusy(true)
    setError('')
    try {
      await openSaved(savedID)
    } finally {
      inProgress.current = false
      setBusy(false)
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inProgress.current || savedID) return
    const fields = new FormData(event.currentTarget)
    const subject = fields.get('topicRef')
    const data = {
      kind,
      title: String(fields.get('title') ?? '').trim(),
      body: String(fields.get('body') ?? ''),
      topicRef: subject ? Number(subject) : null,
      ...(kind === 'link' ? { externalUrl: String(fields.get('externalUrl') ?? '').trim() } : {}),
    }
    if (!data.title || (kind === 'note' && !data.body.trim())) {
      setInvalid([
        ...(!data.title ? ['title'] : []),
        ...(kind === 'note' && !data.body.trim() ? ['body'] : []),
      ])
      setError('请填写标题和笔记正文。')
      return
    }
    if (kind === 'link' && !/^https?:\/\//i.test(data.externalUrl ?? '')) {
      setInvalid(['externalUrl'])
      setError('请输入以 http:// 或 https:// 开头的网址。')
      return
    }
    setInvalid([])

    inProgress.current = true
    setBusy(true)
    setError('')
    try {
      const response = await fetch(resource ? `/api/resources/${resource.id}` : '/api/resources', {
        method: resource ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setError('当前账号无法保存这条资源，请确认登录状态和编辑权限。')
        } else if (response.status === 400 || response.status === 422) {
          setError('请检查必填内容、主题和网址格式。')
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
      setSavedID(result.doc.id)
      showToast(resource ? '修改已保存' : '资料已收录')
      await openSaved(result.doc.id)
    } catch {
      setError('连接中断，请先在科研资料中确认保存状态。')
    } finally {
      inProgress.current = false
      setBusy(false)
    }
  }

  return (
    <form className="library-form" method="post" aria-busy={busy || undefined} data-pending={busy || undefined} onSubmit={save} onChange={event => {
      const name = event.target instanceof HTMLElement ? event.target.getAttribute('name') : ''
      if (!name) return
      const next = invalid.filter(item => item !== name)
      if (next.length !== invalid.length) setInvalid(next)
      if (error && next.length === 0) setError('')
    }}>
      <p>可见范围 · {resource?.visibility === 'public' ? '公开' : '组内'}</p>
      <fieldset disabled={busy || savedID !== undefined}>
        {!resource && !initialKind && (
          <label>
            <span>资源类型</span>
            <select value={kind} onChange={event => setKind(event.target.value === 'link' ? 'link' : 'note')}>
              {readableKinds.map(({ label, value }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        )}
        <label>
          <span>标题</span>
          <input name="title" maxLength={200} defaultValue={resource?.title ?? ''} required
            aria-invalid={invalid.includes('title') || undefined} aria-describedby={invalid.includes('title') ? 'resource-error' : undefined} />
        </label>
        {kind === 'link' && (
          <label>
            <span>网址</span>
            <input type="url" name="externalUrl" defaultValue={resource?.externalUrl ?? ''} placeholder="https://" required
              aria-invalid={invalid.includes('externalUrl') || undefined} aria-describedby={invalid.includes('externalUrl') ? 'resource-error' : undefined} />
          </label>
        )}
        {kind === 'file' && resource && (
          <p className="library-current-file">已上传文件 · {resource.originalName ?? resource.title}</p>
        )}
        <label>
          <span>{kind === 'note' ? '正文' : '备注（可选）'}</span>
          <textarea name="body" rows={kind === 'note' ? 9 : 4} defaultValue={resource?.body ?? ''} required={kind === 'note'}
            aria-invalid={invalid.includes('body') || undefined}
            aria-describedby={['library-markdown-hint', invalid.includes('body') ? 'resource-error' : ''].filter(Boolean).join(' ')} />
        </label>
        <p id="library-markdown-hint" className="library-form-hint">支持 Markdown。</p>
        <label>
          <span>主题（可选）</span>
          <select name="topicRef" defaultValue={selectedTopic ?? ''}>
            <option value="">暂不分类</option>
            {topics.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <button type="submit" aria-busy={busy || undefined} data-pending={busy || undefined}>{busy ? '正在保存…' : savedID ? '已保存' : resource ? '保存修改' : '收录资源'}</button>
      </fieldset>
      {error && <p className="form-error" id="resource-error" role="alert">{error}</p>}
      {savedID && error && (
        <div className="library-form-retry">
          <button type="button" disabled={busy} onClick={retryLocation}>重新定位</button>
          <Link href={`/library/${savedID}`}>打开详情</Link>
        </div>
      )}
    </form>
  )
}
