import Lenis from "lenis";
import "lenis/dist/lenis.css";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// Scroll continuu și lin pe toată pagina, sincronizat cu ScrollTrigger (animațiile urmăresc scroll-ul fără sacadări).
export function startSmoothScroll() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => {};

    const lenis = new Lenis({ lerp: 0.085, anchors: true });
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
        gsap.ticker.remove(tick);
        lenis.destroy();
    };
}
