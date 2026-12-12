import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { finishIntro, introPending, revealIntro } from "../lib/intro";

gsap.registerPlugin(useGSAP);

const LINES = 44;

// Ecranul de deschidere: negru complet, linii verticale care se umplu și un contor care urcă de la 78 la 100.
// La 100 numerele dispar, ecranul se retrage și videoul din hero apare în fade up (vezi Hero.tsx).
export default function Intro() {
    const root = useRef<HTMLDivElement>(null);
    const num = useRef<HTMLSpanElement>(null);

    useGSAP(
        () => {
            const el = root.current;
            if (!el || !introPending()) return;

            const html = document.documentElement;
            html.style.overflow = "hidden"; // fără scroll cât ține intro-ul
            window.scrollTo(0, 0);

            const fills = gsap.utils.toArray<HTMLElement>("[data-fill]", el);
            const counter = { v: 78 };
            const show = () => {
                if (num.current) num.current.textContent = String(Math.round(counter.v));
            };

            const tl = gsap.timeline({
                onComplete: () => {
                    html.style.overflow = "";
                    el.style.display = "none";
                },
            });

            gsap.set(fills, { scaleY: () => gsap.utils.random(0.6, 0.78), opacity: 0.35 });
            gsap.set("[data-bar]", { scaleX: 0.78 });
            show();

            tl.from("[data-line]", { opacity: 0, duration: 0.3, stagger: { each: 0.008, from: "center" }, ease: "power1.out" }, 0)
                .from("[data-meta]", { autoAlpha: 0, y: 14, duration: 0.4, ease: "power3.out" }, 0.1)
                // contorul și liniile urcă împreună: 78 → 100
                .to(counter, { v: 100, duration: 1.5, ease: "power2.inOut", onUpdate: show }, 0.2)
                .to(fills, { scaleY: 1, opacity: 1, duration: 1.3, ease: "power2.out", stagger: { each: 0.02, from: "center" } }, 0.2)
                .to("[data-bar]", { scaleX: 1, duration: 1.5, ease: "power2.inOut" }, 0.2)
                // un mic răgaz la 100, apoi numerele dispar
                .to("[data-meta]", { autoAlpha: 0, y: -24, duration: 0.35, ease: "power2.in" }, ">+0.1")
                .to("[data-bar]", { autoAlpha: 0, duration: 0.3 }, "<")
                .to(fills, { scaleY: 0, duration: 0.5, ease: "power3.in", transformOrigin: "top", stagger: { each: 0.012, from: "edges" } }, "<0.05")
                // ecranul se retrage și arată videoul
                .add(revealIntro, ">-0.1")
                .to(el, { opacity: 0, duration: 0.5, ease: "power1.inOut" }, "<");

            // plasă de siguranță: dacă hero-ul nu a pornit el singur, animațiile pornesc oricum
            const safety = window.setTimeout(finishIntro, 7000);

            return () => {
                window.clearTimeout(safety);
                html.style.overflow = "";
            };
        },
        { scope: root },
    );

    if (!introPending()) return null;

    return (
        <div ref={root} aria-hidden="true" className="fixed inset-0 z-[300] bg-black text-paper">
            {/* liniile verticale: fiecare are o umplere care urcă de jos */}
            <div className="absolute inset-0 flex justify-between px-3 sm:px-6">
                {Array.from({ length: LINES }).map((_, i) => (
                    <span key={i} data-line className="relative h-full w-px bg-white/10">
                        <i data-fill className="absolute inset-x-0 bottom-0 h-full origin-bottom bg-white/45" />
                    </span>
                ))}
            </div>

            {/* contorul */}
            <div data-meta className="absolute inset-x-0 bottom-0 flex items-end justify-between px-6 pb-8 sm:px-10 sm:pb-10">
                <span className="font-brand text-2xl leading-none sm:text-3xl">
                    BrandScope<span className="text-accent">.</span>
                </span>
                <span className="flex items-start font-heading font-extrabold leading-none tracking-tighter">
                    <span ref={num} className="text-[clamp(5rem,20vw,16rem)] tabular-nums">
                        78
                    </span>
                    <span className="mt-[0.5em] text-[clamp(1.25rem,4vw,3rem)] text-accent">%</span>
                </span>
            </div>

            {/* linia de progres de jos */}
            <span data-bar className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-accent" />
        </div>
    );
}
