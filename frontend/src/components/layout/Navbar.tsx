import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '../../lib/cn'
import { site } from '../../content/site'
import Button from '../ui/Button'
import MobileMenu from './MobileMenu'

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const lastY = useRef(0)

  // ascunde la scroll în jos, arată la scroll în sus
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY
      setScrolled(y > 8)
      if (!open) setHidden(y > lastY.current && y > 160)
      lastY.current = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [open])

  // blochează scroll-ul paginii cât timp meniul e deschis; ESC și resize închid
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const mq = window.matchMedia('(min-width: 1024px)')
    const onMq = () => mq.matches && setOpen(false)
    window.addEventListener('keydown', onKey)
    mq.addEventListener('change', onMq)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
      mq.removeEventListener('change', onMq)
    }
  }, [open])

  return (
    <>
      <header
        className={cn(
          'fixed inset-x-0 top-0 z-50 h-nav transition-transform duration-500 ease-out-expo',
          hidden && '-translate-y-full',
        )}
      >
        <div
          className={cn(
            'absolute inset-0 -z-10 border-b transition-colors duration-300',
            scrolled || open ? 'border-line bg-midnight/80 backdrop-blur-md' : 'border-transparent bg-transparent',
          )}
        />
        <div className="container-page flex h-full items-center justify-between gap-6">
          <Link to="/" aria-label={site.nav.homeLabel} className="focus-ring font-display text-h3 font-bold tracking-tight">
            {site.brand.short}
            <span className="text-lime">.</span>
          </Link>

          <nav aria-label="Principal" className="hidden lg:block">
            <ul className="flex items-center gap-8">
              {site.nav.links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className="focus-ring text-small text-paper-dim transition-colors hover:text-paper">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <Button to={site.nav.login.to} variant="ghost" size="sm">{site.nav.login.label}</Button>
            <Button to={site.nav.cta.to} size="sm">{site.nav.cta.label}</Button>
          </div>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? site.nav.closeMenu : site.nav.openMenu}
            className="focus-ring relative -mr-2 grid size-11 place-items-center lg:hidden"
          >
            <span className={cn('absolute h-0.5 w-6 bg-paper transition-transform duration-300', open ? 'rotate-45' : '-translate-y-1.5')} />
            <span className={cn('absolute h-0.5 w-6 bg-paper transition-transform duration-300', open ? '-rotate-45' : 'translate-y-1.5')} />
          </button>
        </div>
      </header>
      <MobileMenu open={open} onClose={() => setOpen(false)} />
    </>
  )
}
