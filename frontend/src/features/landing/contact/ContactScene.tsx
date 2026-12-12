import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef } from "react";
import { usePinnedScene } from "./usePinnedScene";
import { useI18n } from "@/shared/i18n/LanguageContext";
import FanCardArt from "./FanCardArt";
import EmailMenu from "./EmailMenu";
import LinesBackdrop from "@/shared/components/LinesBackdrop";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const CARDS = 9; // ca în referință

// Scroll-ul controlează o singură timeline GSAP (1 unitate = 1svh de scroll).
function build(track: HTMLElement) {
    const stage = track.querySelector<HTMLElement>("[data-stage]")!;

    const ctx = gsap.context(() => {
        const H = stage.clientHeight;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        const veil = stage.querySelector<HTMLElement>("[data-veil]")!;
        const heading = stage.querySelector<HTMLElement>("[data-heading]")!;
        const lines = stage.querySelector<SVGElement>("[data-lines]")!;
        const headline = stage.querySelector<HTMLElement>("[data-headline]")!;
        const anchor = track.querySelector<HTMLElement>("[data-anchor]")!;
        const all = gsap.utils.toArray<HTMLElement>("[data-fan]", stage);
        const cards = all;

        const step = 7.5; // unghiul dintre cărți: 9 cărți → de la −30° la +30°, ca în referință
        const angle = (i: number) => (i - (cards.length - 1) / 2) * step;
        const ch = cards[0].offsetHeight;

        // ---- stări inițiale: cărțile stau îngrămădite în mijloc, sub ecran, cu pivotul mult sub ele ----
        gsap.set(cards, { xPercent: -50, y: 0, rotation: 0, transformOrigin: "50% 260%", autoAlpha: 0 });
        gsap.set(lines, { autoAlpha: 0 });
        gsap.set(headline, { autoAlpha: 0 });

        const tl = gsap.timeline({ paused: true, defaults: { ease: "none" } });

        // ---- 1 · vălul negru urcă peste „Cum funcționează?” ----
        const VEIL = 60;
        tl.fromTo(veil, { yPercent: 0 }, { yPercent: -95, duration: VEIL, ease: "power1.inOut" }, 0);
        tl.to(lines, { autoAlpha: 1, duration: 40 }, VEIL - 10);

        // ---- 2 · „Contact” apare înclinat și se îndreaptă ----
        tl.fromTo(
            heading,
            { autoAlpha: 0, rotation: -9, scale: 0.9, yPercent: 8 },
            { autoAlpha: 1, rotation: 0, scale: 1, yPercent: 0, duration: 75, ease: "power2.out" },
            45,
        );
        const HEAD_AT = 120;
        anchor.style.top = `${HEAD_AT}svh`;
        tl.to(heading, { scale: 0.82, autoAlpha: 0, y: -H * 0.1, duration: 38, ease: "power1.in" }, HEAD_AT + 24);

        // ---- 3 · cărțile urcă împreună din mijloc, apoi se desfac în evantai ----
        const RISE = HEAD_AT + 50;
        const visible = Math.min(ch * 0.95, H * 0.3); // cât din carte rămâne la vedere (~7% din înălțimea ecranului)
        // textul mare din stânga urcă de jos, în fade, odată cu cărțile
        tl.fromTo(headline, { autoAlpha: 0, y: 90 }, { autoAlpha: 1, y: 0, duration: 55, ease: "power2.out" }, RISE);
        tl.set(cards, { autoAlpha: 1 }, RISE);
        tl.to(cards, { y: -visible, duration: 55, ease: "power2.out" }, RISE);
        tl.to(
            cards,
            {
                rotation: (i: number) => angle(i),
                duration: 70,
                ease: "power1.inOut",
                stagger: { each: 0.04, from: "center" },
            },
            RISE + 40,
        );

        tl.to({}, { duration: 50 }); // pauză la final

        track.style.height = `${tl.duration() + 100}svh`;

        ScrollTrigger.create({
            trigger: track,
            start: "top top",
            end: "bottom bottom",
            scrub: reduced ? true : 1.2,
            animation: tl,
        });
    }, stage);

    return () => {
        ctx.revert();
        track.style.height = "";
        stage.querySelectorAll<HTMLElement>("[data-fan]").forEach(c => (c.style.display = ""));
    };
}

export default function ContactScene() {
    const { t } = useI18n();
    const ref = useRef<HTMLElement>(null);
    usePinnedScene(ref, build);

    return (
        // -mt-[100svh]: scena se suprapune peste ultimul ecran din „Cum funcționează?”, ca vălul să-l poată acoperi
        <section ref={ref} className="pointer-events-none relative -mt-[100svh]">
            <span data-anchor id="contact" aria-hidden="true" className="absolute left-0 top-0 h-px w-px" />

            <div data-stage className="pointer-events-none sticky top-0 h-svh overflow-hidden">
                {/* vălul negru care urcă */}
                <div data-veil className="veil absolute inset-x-0 top-full h-[200%]" />

                {/* liniile de fundal */}
                <div data-lines className="absolute inset-0">
                    <LinesBackdrop />
                </div>

                {/* titlul mare */}
                <div data-heading className="absolute inset-0 grid place-items-center">
                    <h2 className="font-heading text-[min(12.5vw,11rem)] font-extrabold leading-none tracking-tighter">
                        {t.contact.heading}
                        <span className="text-accent">{t.contact.mark}</span>
                    </h2>
                </div>

                {/* textul mare, în stânga-sus, în același chenar (lățime și margini) ca restul secțiunilor, fără fundal */}
                <div data-headline className="absolute inset-0 px-3 py-8 sm:px-4 sm:py-20">
                    <div className="mx-auto flex w-full max-w-8xl flex-col gap-10 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
                        <p className="font-heading text-[9vw] font-extrabold leading-[0.95] tracking-tighter sm:text-[min(7vw,7.5rem)]">
                            {t.contact.headlineLines.map((l, i) => (
                                <span key={i}>
                                    {l}
                                    {i < 3 ? <br /> : <span className="text-accent">.</span>}
                                </span>
                            ))}
                        </p>

                        {/* coloana din dreapta: paragraf, buton, email */}
                        <div className="pointer-events-auto flex flex-col items-start gap-5 lg:max-w-md lg:items-end lg:text-right">
                            <p className="text-base text-paper/70 sm:text-lg">{t.contact.text}</p>
                            <EmailMenu email="brandscope2026@gmail.com" />
                        </div>
                    </div>
                </div>

                {/* evantaiul de cărți: ilustrații în linii, numerotate */}
                <div className="absolute inset-x-0 bottom-0 top-full">
                    {Array.from({ length: CARDS }).map((_, i) => (
                        // învelișul urcă drept în sus la hover (GSAP rotește și mută cartea dinăuntru, deci nu le amestecăm)
                        <div
                            key={i}
                            className="pointer-events-none absolute inset-x-0 top-0 transition-transform duration-300 ease-out has-[[data-fan]:hover]:-translate-y-[clamp(0.5rem,1.6vw,1.6rem)]"
                        >
                            <div
                                data-fan
                                className="group pointer-events-auto invisible absolute left-1/2 top-0 aspect-[3/4] w-[clamp(7.5rem,18.8vw,24rem)]"
                            >
                                {/* la hover cartea se înclină 2,5° spre dreapta, în jurul centrului ei */}
                                <div className="size-full origin-center overflow-hidden rounded-2xl bg-paper shadow-2xl transition-transform duration-300 ease-out group-hover:rotate-[2.5deg]">
                                    <FanCardArt index={i} />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}
