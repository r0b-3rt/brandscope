import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useEffect } from 'react'
import LandingPage from '@/features/landing/LandingPage'
import ScrollToTop from '@/shared/components/ScrollToTop'
import CustomCursor from '@/shared/components/CustomCursor'
import LoginPage from '@/features/auth/pages/LoginPage'
import SignUpPage from '@/features/auth/pages/SignUpPage'
import ForgotPasswordPage from '@/features/auth/pages/ForgotPasswordPage'
import VerifyEmailPage from '@/features/auth/pages/VerifyEmailPage'
import ResetPasswordPage from '@/features/auth/pages/ResetPasswordPage'
import ActivatePage from '@/features/auth/pages/ActivatePage'
import AccountPage from './AccountPage'
import FullDashboardSkeleton from '@/shared/layout/DashboardSkeleton'
import { useAuth } from '@/features/auth/AuthContext'
import { AuthProvider } from '@/features/auth/AuthContext'
import { LanguageProvider } from '@/shared/i18n/LanguageContext'
import { startSmoothScroll } from '@/shared/lib/smoothScroll'

// „/”: vizitatorii văd pagina de prezentare, iar cine e autentificat vede direct dashboardul
function Home() {
  const { user, loading } = useAuth()
  if (user) return <AccountPage />
  if (loading && localStorage.getItem('bs_session')) return <FullDashboardSkeleton />
  return <LandingPage />
}

export default function App() {
  useEffect(() => startSmoothScroll(), [])

  return (
    <BrowserRouter>
      <LanguageProvider>
      <AuthProvider>
      <ScrollToTop />
      <CustomCursor />
      <Routes>
        <Route
          path="/"
          element={<Home />}
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<Navigate to="/signup/influencer" replace />} />
        <Route path="/signup/:role" element={<SignUpPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/activate" element={<ActivatePage />} />
        <Route path="/cont" element={<Navigate to="/" replace />} />
        <Route path="/cont/campanii" element={<AccountPage section="campaigns" />} />
        <Route path="/cont/campanii/:id" element={<AccountPage section="workspace" />} />
        <Route path="/cont/rapoarte/:id" element={<AccountPage section="report" />} />
        <Route path="/cont/campanii/:id/colaborare" element={<AccountPage section="collaboration" />} />
        <Route path="/cont/campanii/:id/colaborare/:creatorId" element={<AccountPage section="collaboration" />} />
        <Route path="/cont/live" element={<AccountPage section="live" />} />
        <Route path="/cont/live/:id" element={<AccountPage section="live" />} />
        <Route path="/cont/festivaluri" element={<AccountPage section="festivals" />} />
        <Route path="/cont/festivaluri/:id" element={<AccountPage section="festivals" />} />
        <Route path="/cont/festival" element={<AccountPage section="festivalSettings" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
  )
}
