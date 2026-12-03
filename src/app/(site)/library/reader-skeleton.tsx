export function ReaderSkeleton() {
  return (
    <div className="library-skeleton" role="status" aria-busy="true">
      <p className="library-skeleton-status">正在读取资料…</p>
      <span className="skeleton-block skeleton-title" />
      <span className="skeleton-block skeleton-meta" />
      <span className="skeleton-block" />
      <span className="skeleton-block" />
      <span className="skeleton-block" />
      <span className="skeleton-block skeleton-short" />
    </div>
  )
}
