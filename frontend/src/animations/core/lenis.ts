import Lenis from 'lenis'
import { gsap, ScrollTrigger } from './gsap'

// Optional smooth scroll, synced with ScrollTrigger. Call once, return value stops it.
export function startLenis() {
  const lenis = new Lenis({ lerp: 0.1 })
  lenis.on('scroll', ScrollTrigger.update)
  const tick = (t: number) => lenis.raf(t * 1000)
  gsap.ticker.add(tick)
  gsap.ticker.lagSmoothing(0)
  return () => { gsap.ticker.remove(tick); lenis.destroy() }
}
