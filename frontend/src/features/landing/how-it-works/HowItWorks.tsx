import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { hoverProps } from "@/shared/lib/cardHover";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { HERO_SPEED, REVEAL_HIDDEN, REVEAL_SHOWN } from "@/shared/lib/motion";

gsap.registerPlugin(ScrollTrigger, useGSAP);


// `magnetic` + `.edge-glow` (din index.css) = același arc luminos pe border ca la butoane; la hover crește la 103% (cu GSAP, ca să meargă împreună cu animația de intrare)
const boxClass =
    "magnetic relative flex cursor-pointer min-h-48 flex-col gap-6 rounded-3xl border border-paper/15 p-6 transition-colors duration-300 hover:z-10 hover:bg-white/5 sm:p-8";

type BoxData = { n: string; title: string; text: string };

function Box({ n, title, text }: BoxData) {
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
    const { t } = useI18n();
    const BOXES: BoxData[] = t.how.boxes.map((b, i) => ({ n: `0${i + 1}`, ...b }));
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

            // „Cum funcționează?” se oprește pe loc: ecranul rămâne fix cât parcurgi puțin scroll, ca să nu treci prin secțiune fără să o vezi.
            // Dacă secțiunea încape într-un ecran, se oprește când ajunge sus; dacă e mai înaltă (ecrane scunde), se oprește când i se vede finalul.
            // Pe telefon curge normal.
            const mm = gsap.matchMedia();
            mm.add("(min-width: 1024px)", () => {
                const pin = ScrollTrigger.create({
                    trigger: section,
                    start: () => (section.offsetHeight > window.innerHeight + 2 ? "bottom bottom" : "top top"),
                    end: "+=75%",
                    pin: true,
                    pinSpacing: true,
                    invalidateOnRefresh: true,
                });
                return () => pin.kill();
            });
            return () => mm.revert();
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
                        {t.how.titleLines[0]}
                        <br />
                        {t.how.titleLines[1]}<span className="text-accent">{t.how.mark}</span>
                    </h2>
                    <p data-hw-text className="max-w-xs text-base text-paper/60 sm:text-lg lg:max-w-3xl lg:flex-1 lg:text-right">
                        {t.how.intro}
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
