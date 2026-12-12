import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { replayOnView } from "./replayOnView";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { HERO_SPEED } from "@/shared/lib/motion";

gsap.registerPlugin(useGSAP);

// Statistici din ideea produsului (nu sunt cifre inventate de performanță).
const STATS = [
    { value: 24, suffix: "H" },
    { value: 4, suffix: "" },
    { value: 3, suffix: "" },
];

// La fiecare intrare în hero: liniuța accent apare prima, numărul urcă de la 0, eticheta apare de la stânga la dreapta.
export default function HeroStats() {
    const { t } = useI18n();
    const ref = useRef<HTMLDListElement>(null);

    useGSAP(
        () => {
            const root = ref.current!;
            const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            const items = gsap.utils.toArray<HTMLElement>("[data-stat]", root);

            const tl = gsap.timeline({ paused: true }).timeScale(HERO_SPEED);
            items.forEach((item, i) => {
                const bar = item.querySelector("[data-bar]");
                const label = item.querySelector("[data-label]");
                const suffix = item.querySelector("[data-suffix]");
                const num = item.querySelector<HTMLElement>("[data-num]")!;
                const target = STATS[i].value;
                const counter = { v: 0 };
                const at = i * 0.18;

                tl.fromTo(bar, { scaleY: 0 }, { scaleY: 1, duration: 0.45, ease: "power3.out" }, at)
                    .fromTo(
                        label,
                        { clipPath: "inset(0 100% 0 0)", opacity: 0, x: -10 },
                        { clipPath: "inset(0 0% 0 0)", opacity: 1, x: 0, duration: 0.7, ease: "power2.out" },
                        at + 0.2,
                    )
                    .fromTo(
                        counter,
                        { v: 0 },
                        {
                            v: target,
                            duration: 1.6,
                            ease: "power2.out",
                            onUpdate: () => {
                                num.textContent = String(Math.round(counter.v));
                            },
                        },
                        at,
                    )
                    .fromTo(num, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.5, ease: "power2.out" }, at);

                // sufixul (ex. „H”) apare odată cu fade-ul lateral al etichetei
                if (suffix) {
                    tl.fromTo(
                        suffix,
                        { clipPath: "inset(0 100% 0 0)", opacity: 0, x: -10 },
                        { clipPath: "inset(0 0% 0 0)", opacity: 1, x: 0, duration: 0.7, ease: "power2.out" },
                        at + 0.2,
                    );
                }
            });

            const reset = () => {
                tl.pause(0);
                items.forEach(item => {
                    item.querySelector<HTMLElement>("[data-num]")!.textContent = "0";
                });
            };

            if (reduced) {
                tl.progress(1);
                return;
            }

            // se rulează de fiecare dată când hero-ul intră în ecran (sus sau înapoi), și se resetează când iese.
            // IntersectionObserver merge și când pagina nu are încă scroll.
            reset();
            return replayOnView(
                root.closest("section") ?? root,
                () => tl.restart(),
                () => reset(),
            );
        },
        { scope: ref },
    );

    return (
        <dl ref={ref} className="flex gap-8 sm:gap-12">
            {STATS.map((s, i) => (
                <div key={i} data-stat className="flex flex-col gap-1">
                    <dd className="order-first font-heading text-3xl font-bold leading-none tabular-nums sm:text-5xl">
                        <span data-num>{s.value}</span>
                        {s.suffix && (
                            <span data-suffix className="inline-block">
                                {s.suffix}
                            </span>
                        )}
                    </dd>
                    <dt className="relative pl-2 text-[0.65rem] uppercase leading-tight tracking-widest text-paper/50 sm:text-xs">
                        <span data-bar aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 origin-top bg-accent" />
                        <span data-label className="block">
                            {t.hero.stats[i]}
                        </span>
                    </dt>
                </div>
            ))}
        </dl>
    );
}
