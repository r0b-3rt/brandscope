import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { useEffect } from 'react'
import Hero from './components/Hero'
import WhatWeDo from './components/WhatWeDo'
import { startSmoothScroll } from './lib/smoothScroll'

export default function App() {
  useEffect(() => startSmoothScroll(), [])

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={<WhatWeDo hero={<Hero />} />}
        />
      </Routes>
    </BrowserRouter>
  )
}
