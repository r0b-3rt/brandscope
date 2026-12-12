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
import { AuthProvider } from './lib/AuthContext'
import { startSmoothScroll } from './lib/smoothScroll'

export default function App() {
  useEffect(() => startSmoothScroll(), [])

  return (
    <BrowserRouter>
      <AuthProvider>
      <ScrollToTop />
      <CustomCursor />
      <Routes>
        <Route
          path="/"
          element={
            <>
              <WhatWeDo hero={<Hero />} />
              <HowItWorks />
              <ContactScene />
            </>
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<Navigate to="/signup/influencer" replace />} />
        <Route path="/signup/:role" element={<SignUpPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/cont" element={<AccountPage />} />
        <Route path="/cont/campanii" element={<AccountPage section="campaigns" />} />
        <Route path="/cont/campanii/:id" element={<AccountPage section="workspace" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
