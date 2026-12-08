import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <main className="page-center">
      <h1>Page not found</h1>
      <p className="muted">The page you asked for does not exist.</p>
      <Link className="btn btn-primary" to="/">
        Back to SplitIt
      </Link>
    </main>
  )
}
