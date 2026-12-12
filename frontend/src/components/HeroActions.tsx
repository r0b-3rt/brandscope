import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { replayOnView } from "../hooks/replayOnView";
import { HERO_SPEED, REVEAL_HIDDEN, REVEAL_SHOWN } from "../lib/motion";
import MagneticButton from "./MagneticButton";

gsap.registerPlugin(useGSAP);

// Dreapta-jos: textul apare primul, apoi cele două butoane, pe rând, de la stânga la dreapta.
// Animăm „învelișurile” butoanelor, nu butoanele (ele își folosesc singure transformările pentru efectul magnetic).
export default function HeroActions() {
    const ref = useRef<HTMLDivElement>(null);

    useGSAP(
        () => {
            const root = ref.current!;
            const tl = gsap.timeline({ paused: true }).timeScale(HERO_SPEED);
            tl.fromTo("[data-act-text]", REVEAL_HIDDEN, { ...REVEAL_SHOWN, duration: 0.9, ease: "power2.out" }, 0.45).fromTo(
                "[data-act-btn]",
                REVEAL_HIDDEN,
                // clipPath se șterge la final, ca să nu taie lumina de pe border la hover
                { ...REVEAL_SHOWN, duration: 0.8, ease: "power2.out", stagger: 0.15, clearProps: "clipPath" },
                0.7,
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
        <div ref={ref} className="flex shrink-0 flex-col gap-4 lg:items-end">
            <p data-act-text className="max-w-xs text-sm text-paper/50 lg:text-right">
                Vrei să începi? Alege tipul de cont. Conturile de festival le creăm noi.
            </p>
            <div className="flex flex-wrap gap-4">
                <div data-act-btn>
                    <MagneticButton to="/signup/influencer">
                        Cont influencer <span className="text-accent">↗</span>
                    </MagneticButton>
                </div>
                <div data-act-btn>
                    <MagneticButton to="/signup/sponsor">
                        Cont sponsor <span className="text-accent">↗</span>
                    </MagneticButton>
                </div>
            </div>
        </div>
    );
}
