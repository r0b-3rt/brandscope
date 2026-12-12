import type { ReactNode } from 'react'
import Navbar from './Navbar'

export default function PageShell({ children }: { children: ReactNode }) {
  return (
    <>
      <Navbar />
      <main>{children}</main>
    </>
  )
}
