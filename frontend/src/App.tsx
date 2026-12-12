import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useEffect } from 'react'
import Hero from './components/Hero'
import WhatWeDo from './components/WhatWeDo'
import HowItWorks from './components/HowItWorks'
import ContactScene from './components/ContactScene'
import ScrollToTop from './components/ScrollToTop'
import CustomCursor from './components/CustomCursor'
import LoginPage from './pages/LoginPage'
import SignUpPage from './pages/SignUpPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import AccountPage from './pages/AccountPage'
import Intro from './components/Intro'
import FullDashboardSkeleton from './components/dashboard/DashboardSkeleton'
import { useAuth } from './lib/AuthContext'
import { AuthProvider } from './lib/AuthContext'
import { LanguageProvider } from './i18n/LanguageContext'
import { startSmoothScroll } from './lib/smoothScroll'

// „/”: vizitatorii văd pagina de prezentare, iar cine e autentificat vede direct dashboardul
function Home() {
  const { user, loading } = useAuth()
  if (user) return <AccountPage />
  if (loading && localStorage.getItem('bs_session')) return <FullDashboardSkeleton />
  return (
    <>
      <Intro />
      <WhatWeDo hero={<Hero />} />
      <HowItWorks />
      <ContactScene />
    </>
  )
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
        <Route path="/cont" element={<Navigate to="/" replace />} />
        <Route path="/cont/campanii" element={<AccountPage section="campaigns" />} />
        <Route path="/cont/campanii/:id" element={<AccountPage section="workspace" />} />
        <Route path="/cont/rapoarte/:id" element={<AccountPage section="report" />} />
        <Route path="/cont/campanii/:id/colaborare" element={<AccountPage section="collaboration" />} />
        <Route path="/cont/campanii/:id/colaborare/:creatorId" element={<AccountPage section="collaboration" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
  )
}
