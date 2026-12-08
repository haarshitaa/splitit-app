import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'

export function LandingPage() {
  const { session } = useAuth()

  return (
    <div className="landing">
      <header className="nav">
        <Link to="/" className="brand">
          SplitIt
        </Link>
        <nav className="nav-actions">
          {session ? (
            <Link className="btn btn-primary" to="/app">
              Open app
            </Link>
          ) : (
            <>
              <Link className="btn btn-ghost" to="/login">
                Sign in
              </Link>
              <Link className="btn btn-primary" to="/signup">
                Create account
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="hero">
        <div>
          <p className="eyebrow">Shared expenses, without the maths</p>
          <h1>Split bills. Track balances. Settle with UPI.</h1>
          <p className="hero-copy">
            SplitIt keeps an exact, auditable record of who paid, who owes and
            what is left — for trips, homes and everything in between.
          </p>
          <div className="hero-actions">
            <Link className="btn btn-primary" to={session ? '/app' : '/signup'}>
              {session ? 'Go to dashboard' : 'Start free'}
            </Link>
            <Link className="btn btn-ghost" to="/login">
              I already have an account
            </Link>
          </div>
          <p className="muted small">
            INR only · email verification · UPI assistance (payments stay in your
            own UPI app)
          </p>
        </div>

        <div className="hero-card">
          <div className="hero-card-row">
            <span>Roommates</span>
            <strong>₹4,280 owed</strong>
          </div>
          <div className="hero-card-row">
            <span>Goa trip</span>
            <strong className="positive">You are owed ₹1,150</strong>
          </div>
          <div className="hero-card-row">
            <span>Movie night</span>
            <strong className="muted">Settled up</strong>
          </div>
          <div className="hero-card-footer">Balances are derived from the ledger, never guessed.</div>
        </div>
      </main>

      <section className="features">
        <article className="card">
          <h2>Five ways to split</h2>
          <p>Equal, exact, percentage, shares, or multiple payers. Totals always reconcile to the paisa.</p>
        </article>
        <article className="card">
          <h2>Clear balances</h2>
          <p>See who owes whom, per group and overall, with a drill-down to every contributing expense.</p>
        </article>
        <article className="card">
          <h2>UPI, honestly</h2>
          <p>Copy a UPI ID or scan a QR, pay in your own app, then record it. Never confused with a bank-verified payment.</p>
        </article>
      </section>
    </div>
  )
}
