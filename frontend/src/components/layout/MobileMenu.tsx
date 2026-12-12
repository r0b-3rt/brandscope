import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { gsap, useGSAP } from '../../animations/core/gsap'
import { prefersReducedMotion } from '../../animations/core/reducedMotion'
import { site } from '../../content/site'
import Button from '../ui/Button'

type Props = { open: boolean; onClose: () => void }

export default function MobileMenu({ open, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const el = ref.current
      if (!el) return
      const d = prefersReducedMotion() ? 0 : 1
      gsap.killTweensOf([el, '[data-item]'])
      if (open) {
        gsap.set(el, { autoAlpha: 1 })
        gsap.fromTo(el, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 0.7 * d, ease: 'expo.out' })
        gsap.fromTo('[data-item]', { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7 * d, stagger: 0.06 * d, delay: 0.15 * d, ease: 'expo.out' })
      } else if (el.style.visibility) {
        // doar la închidere reală, nu la prima randare
        gsap.to(el, { autoAlpha: 0, duration: 0.25 * d, overwrite: true })
      }
    },
    { dependencies: [open], scope: ref },
  )

  return (
    <div
      ref={ref}
      id="mobile-menu"
      role="dialog"
      aria-modal="true"
      aria-label={site.nav.menuTitle}
      aria-hidden={!open}
      className="invisible fixed inset-0 z-40 flex flex-col bg-midnight pt-nav opacity-0 lg:hidden"
    >
      <nav className="container-page flex flex-1 flex-col justify-between pb-10">
        <ul className="mt-stack flex flex-col">
          {site.nav.links.map((l) => (
            <li key={l.href} data-item className="border-b border-line">
              <a href={l.href} onClick={onClose} tabIndex={open ? 0 : -1} className="focus-ring block py-4 font-display text-h2 text-paper hover:text-lime">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
        <div data-item className="flex flex-col gap-3">
          <Button to={site.nav.cta.to} onClick={onClose} tabIndex={open ? 0 : -1}>{site.nav.cta.label}</Button>
          <Button to={site.nav.login.to} variant="outline" onClick={onClose} tabIndex={open ? 0 : -1}>{site.nav.login.label}</Button>
          <Link to="/" className="sr-only" tabIndex={-1}>{site.brand.name}</Link>
        </div>
      </nav>
    </div>
  )
}
