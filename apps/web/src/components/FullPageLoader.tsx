export function FullPageLoader({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="page-center">
      <div className="spinner" aria-hidden="true" />
      <p className="muted">{label}</p>
    </div>
  )
}
