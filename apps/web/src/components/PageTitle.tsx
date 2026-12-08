import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const TITLES: [RegExp, string][] = [
  [/^\/$/, 'SplitIt'],
  [/^\/login$/, 'Sign in'],
  [/^\/signup$/, 'Create account'],
  [/^\/verify-email$/, 'Verify email'],
  [/^\/forgot-password$/, 'Reset password'],
  [/^\/reset-password$/, 'Choose a new password'],
  [/^\/app$/, 'Dashboard'],
  [/^\/app\/groups\/new$/, 'Create group'],
  [/^\/app\/groups\/[^/]+\/expenses\/new$/, 'Add expense'],
  [/^\/app\/groups\/[^/]+\/expenses$/, 'Expenses'],
  [/^\/app\/groups\/[^/]+\/report$/, 'Group report'],
  [/^\/app\/groups\/[^/]+$/, 'Group'],
  [/^\/app\/groups$/, 'Groups'],
  [/^\/app\/expenses\/[^/]+\/edit$/, 'Edit expense'],
  [/^\/app\/expenses\/[^/]+$/, 'Expense'],
  [/^\/app\/friends\/[^/]+\/expenses\/new$/, 'Add friend expense'],
  [/^\/app\/friends\/[^/]+$/, 'Friend'],
  [/^\/app\/friends$/, 'Friends'],
  [/^\/app\/notifications$/, 'Alerts'],
  [/^\/app\/settings\/payments$/, 'Payment details'],
  [/^\/join\//, 'Join group'],
]

export function PageTitle() {
  const { pathname } = useLocation()

  useEffect(() => {
    const match = TITLES.find(([pattern]) => pattern.test(pathname))
    document.title = match ? `${match[1]} · SplitIt` : 'Page not found · SplitIt'
  }, [pathname])

  return null
}
