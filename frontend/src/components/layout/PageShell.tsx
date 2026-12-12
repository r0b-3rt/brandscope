import type { ReactNode } from 'react'

export default function PageShell({ children }: { children: ReactNode }) {
  return <main>{children}</main>
}
