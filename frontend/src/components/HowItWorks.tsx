import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { hoverProps } from "../lib/cardHover";
import { HERO_SPEED, REVEAL_HIDDEN, REVEAL_SHOWN } from "../lib/motion";

gsap.registerPlugin(ScrollTrigger, useGSAP);

// 4 pași: două surse de date, AI-ul care le leagă, raportul pentru sponsor.
// Primul rând e 55/45, al doilea 35/65 (cel mare e rezultatul: raportul sponsorului).
const BOXES = [
    {
        n: "01",
        title: "Festivalul aduce datele de la stand",
        text: "Echipa BrandScope creează contul. Festivalul urmărește traficul în timp real și încarcă vânzările sponsorilor.",
    },
    {
        n: "02",
        title: "Influencerul aduce clipurile",
        text: "Își conectează TikTok, Instagram și YouTube și urmează cerințele campaniei.",
    },
    {
        n: "03",
        title: "AI-ul leagă totul",
        text: "Găsește brandul în clipuri și îl pune lângă traficul și vânzările de la stand.",
    },
    {
        n: "04",
        title: "Sponsorul primește dovada",
        text: "Un raport interactiv, descărcabil în PDF, în 24 de ore, cu oferta de reînnoire gata de trimis.",
    },
];

// `magnetic` + `.edge-glow` (din index.css) = același arc luminos pe border ca la butoane; la hover crește la 103% (cu GSAP, ca să meargă împreună cu animația de intrare)
const boxClass =
    "magnetic relative flex cursor-pointer min-h-48 flex-col gap-6 rounded-3xl border border-paper/15 p-6 transition-colors duration-300 hover:z-10 hover:bg-white/5 sm:p-8";

function Box({ n, title, text }: (typeof BOXES)[number]) {
    return (
        <div data-hw-box className={boxClass} {...hoverProps}>
            <span aria-hidden="true" className="edge-glow" />
            <span className="text-xs font-medium uppercase tracking-widest text-accent">{n}</span>
            <h3 className="font-heading text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{title}</h3>
            <p className="mt-auto max-w-md text-sm text-paper/60 sm:text-base">{text}</p>
        </div>
    );
}

export default function HowItWorks() {
    const ref = useRef<HTMLElement>(null);

    // la intrarea în ecran: titlul și paragraful apar lateral, apoi chenarele urcă pe rând; se reia la fiecare revenire
    useGSAP(
        () => {
            const section = ref.current!;
            const tl = gsap.timeline({ paused: true }).timeScale(HERO_SPEED);
            // titlul apare înclinat și se îndreaptă, ca „Ce face?”
            tl.fromTo(
                "[data-hw-title]",
                { autoAlpha: 0, rotation: -9, scale: 0.9, yPercent: 8, transformOrigin: "left center" },
                { autoAlpha: 1, rotation: 0, scale: 1, yPercent: 0, duration: 1.2, ease: "power2.out" },
                0,
            )
                .fromTo(
                    "[data-hw-text]",
                    REVEAL_HIDDEN,
                    { ...REVEAL_SHOWN, duration: 0.9, ease: "power2.out", clearProps: "clipPath" },
                    0.25,
                )
                .fromTo(
                    "[data-hw-box]",
                    { autoAlpha: 0, y: 50 },
                    { autoAlpha: 1, y: 0, duration: 0.9, ease: "power3.out", stagger: 0.14 },
                    0.5,
                );

            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                tl.progress(1);
                return;
            }

            tl.pause(0);
            ScrollTrigger.create({
                trigger: section,
                start: "top 65%",
                onEnter: () => tl.restart(),
                onLeaveBack: () => tl.pause(0),
            });
        },
        { scope: ref },
    );

    return (
        <section ref={ref} id="cum-functioneaza" className="px-3 py-8 sm:px-4 sm:py-20">
            <div className="mx-auto flex w-full max-w-8xl flex-col gap-10 p-6 sm:p-8 lg:min-h-[calc(100svh-10rem)] lg:gap-14">
                {/* sus: titlul în stânga, paragraful în dreapta */}
                <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between lg:gap-12">
                    <h2
                        data-hw-title
                        className="font-heading text-[7.4vw] font-extrabold sm:text-[clamp(2.25rem,4.4vw,4.5rem)] lg:shrink-0 leading-[0.95] tracking-tighter"
                    >
                        Cum
                        <br />
                        funcționează<span className="text-accent">?</span>
                    </h2>
                    <p data-hw-text className="max-w-xs text-base text-paper/60 sm:text-lg lg:max-w-3xl lg:flex-1 lg:text-right">
                        Trei tipuri de cont, un singur circuit: festivalul și influencerii aduc datele, AI-ul le leagă, iar
                        sponsorul primește raportul cu dovezi.
                    </p>
                </div>

                {/* jos: patru chenare, 55/45 și 35/65 */}
                <div className="flex flex-1 flex-col gap-4 sm:gap-5">
                    <div className="grid flex-1 grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-[55fr_45fr]">
                        <Box {...BOXES[0]} />
                        <Box {...BOXES[1]} />
                    </div>
                    <div className="grid flex-1 grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-[35fr_65fr]">
                        <Box {...BOXES[2]} />
                        <Box {...BOXES[3]} />
                    </div>
                </div>
            </div>
        </section>
    );
}
