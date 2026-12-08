import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { PublicOnly } from './auth/PublicOnly'
import { RequireAuth } from './auth/RequireAuth'
import { AppLayout } from './components/AppLayout'
import { LandingPage } from './pages/LandingPage'
import { LoginPage } from './pages/LoginPage'
import { SignupPage } from './pages/SignupPage'
import { VerifyEmailPage } from './pages/VerifyEmailPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { DashboardPage } from './pages/DashboardPage'
import { GroupsPage } from './pages/GroupsPage'
import { CreateGroupPage } from './pages/CreateGroupPage'
import { GroupDetailPage } from './pages/GroupDetailPage'
import { GroupExpensesPage } from './pages/GroupExpensesPage'
import { ExpenseFormPage } from './pages/ExpenseFormPage'
import { ExpenseDetailPage } from './pages/ExpenseDetailPage'
import { PaymentSettingsPage } from './pages/PaymentSettingsPage'
import { FriendExpensePage } from './pages/FriendExpensePage'
import { FriendDetailPage } from './pages/FriendDetailPage'
import { NotificationsPage } from './pages/NotificationsPage'
import { FriendsPage } from './pages/FriendsPage'
import { JoinGroupPage } from './pages/JoinGroupPage'
import { NotFoundPage } from './pages/NotFoundPage'

export default function App() {
  return (
    <BrowserRouter>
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
    </BrowserRouter>
  )
}
