import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { PublicOnly } from './auth/PublicOnly'
import { RequireAuth } from './auth/RequireAuth'
import { AppLayout } from './components/AppLayout'
import { FullPageLoader } from './components/FullPageLoader'
import { OfflineBanner } from './components/OfflineBanner'
import { PageTitle } from './components/PageTitle'

const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((module) => ({ default: module.LandingPage })),
)
const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((module) => ({ default: module.LoginPage })),
)
const SignupPage = lazy(() =>
  import('./pages/SignupPage').then((module) => ({ default: module.SignupPage })),
)
const VerifyEmailPage = lazy(() =>
  import('./pages/VerifyEmailPage').then((module) => ({ default: module.VerifyEmailPage })),
)
const ForgotPasswordPage = lazy(() =>
  import('./pages/ForgotPasswordPage').then((module) => ({ default: module.ForgotPasswordPage })),
)
const ResetPasswordPage = lazy(() =>
  import('./pages/ResetPasswordPage').then((module) => ({ default: module.ResetPasswordPage })),
)
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })),
)
const GroupsPage = lazy(() =>
  import('./pages/GroupsPage').then((module) => ({ default: module.GroupsPage })),
)
const CreateGroupPage = lazy(() =>
  import('./pages/CreateGroupPage').then((module) => ({ default: module.CreateGroupPage })),
)
const GroupDetailPage = lazy(() =>
  import('./pages/GroupDetailPage').then((module) => ({ default: module.GroupDetailPage })),
)
const GroupExpensesPage = lazy(() =>
  import('./pages/GroupExpensesPage').then((module) => ({ default: module.GroupExpensesPage })),
)
const GroupReportPage = lazy(() =>
  import('./pages/GroupReportPage').then((module) => ({ default: module.GroupReportPage })),
)
const ExpenseFormPage = lazy(() =>
  import('./pages/ExpenseFormPage').then((module) => ({ default: module.ExpenseFormPage })),
)
const ExpenseDetailPage = lazy(() =>
  import('./pages/ExpenseDetailPage').then((module) => ({ default: module.ExpenseDetailPage })),
)
const PaymentSettingsPage = lazy(() =>
  import('./pages/PaymentSettingsPage').then((module) => ({ default: module.PaymentSettingsPage })),
)
const FriendExpensePage = lazy(() =>
  import('./pages/FriendExpensePage').then((module) => ({ default: module.FriendExpensePage })),
)
const FriendDetailPage = lazy(() =>
  import('./pages/FriendDetailPage').then((module) => ({ default: module.FriendDetailPage })),
)
const NotificationsPage = lazy(() =>
  import('./pages/NotificationsPage').then((module) => ({ default: module.NotificationsPage })),
)
const FriendsPage = lazy(() =>
  import('./pages/FriendsPage').then((module) => ({ default: module.FriendsPage })),
)
const JoinGroupPage = lazy(() =>
  import('./pages/JoinGroupPage').then((module) => ({ default: module.JoinGroupPage })),
)
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })),
)

export default function App() {
  return (
    <BrowserRouter>
      <OfflineBanner />
      <PageTitle />
      <Suspense fallback={<FullPageLoader label="Loading SplitIt..." />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />

          <Route element={<PublicOnly />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
          </Route>

          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route element={<RequireAuth />}>
            <Route element={<AppLayout />}>
              <Route path="/app" element={<DashboardPage />} />
              <Route path="/app/groups" element={<GroupsPage />} />
              <Route path="/app/groups/new" element={<CreateGroupPage />} />
              <Route path="/app/groups/:groupId" element={<GroupDetailPage />} />
              <Route path="/app/groups/:groupId/expenses" element={<GroupExpensesPage />} />
              <Route path="/app/groups/:groupId/report" element={<GroupReportPage />} />
              <Route path="/app/groups/:groupId/expenses/new" element={<ExpenseFormPage />} />
              <Route path="/app/expenses/:expenseId" element={<ExpenseDetailPage />} />
              <Route path="/app/expenses/:expenseId/edit" element={<ExpenseFormPage />} />
              <Route path="/app/settings/payments" element={<PaymentSettingsPage />} />
              <Route path="/app/notifications" element={<NotificationsPage />} />
              <Route path="/app/friends" element={<FriendsPage />} />
              <Route path="/app/friends/:friendId" element={<FriendDetailPage />} />
              <Route path="/app/friends/:friendId/expenses/new" element={<FriendExpensePage />} />
              <Route path="/join/:token" element={<JoinGroupPage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
