import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Avatar } from './Avatar'
import { NotificationBell } from './NotificationBell'

export function AppLayout() {
  const { profile, user, signOut } = useAuth()
  const displayName = profile?.display_name ?? user?.email ?? 'You'

  return (
    <div className="app-shell">
      <header className="app-nav">
        <Link to="/app" className="brand">
          SplitIt
        </Link>
        <nav className="app-nav-links">
          <NavLink
            to="/app"
            end
            className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
          >
            Dashboard
          </NavLink>
          <NavLink
            to="/app/groups"
            className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
          >
            Groups
          </NavLink>
          <NavLink
            to="/app/friends"
            className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
          >
            Friends
          </NavLink>
          <NotificationBell />
        </nav>
        <div className="app-nav-user">
          <Avatar name={displayName} url={profile?.avatar_url} size={30} />
          <span className="app-nav-name">{displayName}</span>
          <button
            className="btn btn-ghost btn-small"
            type="button"
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </div>
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  )
}
