import { useRef } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { replayOnView } from "../hooks/replayOnView";
import { HERO_SPEED, REVEAL_HIDDEN, REVEAL_SHOWN } from "../lib/motion";

gsap.registerPlugin(useGSAP);

export default function HeroCopy() {
    const ref = useRef<HTMLDivElement>(null);

    useGSAP(
        () => {
            const root = ref.current!;
            const tl = gsap.timeline({ paused: true }).timeScale(HERO_SPEED);
            tl.fromTo("[data-copy-title]", REVEAL_HIDDEN, { ...REVEAL_SHOWN, duration: 1.1, ease: "power3.out" }, 0).fromTo(
                "[data-copy-text]",
                REVEAL_HIDDEN,
                { ...REVEAL_SHOWN, duration: 0.9, ease: "power2.out" },
                0.25,
            );

            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                tl.progress(1);
                return;
            }

            tl.pause(0);
            return replayOnView(
                root.closest("section") ?? root,
                () => tl.restart(),
                () => tl.pause(0),
            );
        },
        { scope: ref },
    );

    return (
        <div ref={ref} className="flex min-w-0 flex-col gap-4 sm:gap-6">
            <Link
                data-copy-title
                to="/"
                className="w-fit font-brand text-[min(12vw,12rem)] leading-[0.85] tracking-tight"
            >
                BrandScope<span className="text-accent">.</span>
            </Link>
            <p
                data-copy-text
                className="max-w-4xl font-heading text-base font-semibold leading-snug text-paper/50 sm:text-xl"
            >
                Dovada că sponsorizarea a funcționat. Găsim automat fiecare apariție a brandului în clipuri, o legăm de
                datele de la stand și livrăm raportul fiecărui sponsor în 24 de ore.
            </p>
        </div>
    );
}
