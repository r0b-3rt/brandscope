import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef } from "react";
import { replayOnView } from "../hooks/replayOnView";
import { HERO_SPEED, REVEAL_HIDDEN, REVEAL_SHOWN } from "../lib/motion";
import ScribbleLink from "./ScribbleLink";
import { useAuth } from "../lib/AuthContext";

gsap.registerPlugin(useGSAP);

// secțiunile paginii (ancore) + Login ultimul, care duce pe altă pagină
const LINKS = [
    { label: "Ce face?", href: "#ce-face" },
    { label: "Cum funcționează?", href: "#cum-functioneaza" },
    { label: "Contact", href: "#contact" },
    { label: "Login", to: "/login" },
];

const linkClass = "text-paper/70 transition-colors hover:text-paper";

export default function HeroNav() {
    const ref = useRef<HTMLElement>(null);
    const { user } = useAuth();
    // dacă ești autentificat, „Login” devine „Contul meu”
    const links = LINKS.map(l => (l.to && user ? { label: "Contul meu", to: "/cont" } : l));

    useGSAP(
        () => {
            const root = ref.current!;
            const tl = gsap.timeline({ paused: true }).timeScale(HERO_SPEED);
            // linkurile apar pe rând, de la stânga la dreapta
            tl.fromTo(
                "[data-nav-item]",
                REVEAL_HIDDEN,
                // clipPath se șterge la final, ca să nu taie liniile desenate sub link
                { ...REVEAL_SHOWN, duration: 0.55, ease: "power2.out", stagger: 0.09, clearProps: "clipPath" },
                0.2,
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
        <nav ref={ref} aria-label="Principal" className="self-end sm:self-auto">
            <ul className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1 text-sm font-medium lg:gap-x-5 xl:gap-x-6 xl:text-base">
                {links.map(l => (
                    <li key={l.label} data-nav-item>
                        {l.to ? (
                            // Login: text accent, liniile desenate sunt albe ca să se vadă
                            <ScribbleLink to={l.to} className="text-accent" scribbleClass="text-paper">
                                {l.label}
                            </ScribbleLink>
                        ) : (
                            <ScribbleLink href={"href" in l ? l.href : undefined} className={linkClass}>
                                {l.label}
                            </ScribbleLink>
                        )}
                    </li>
                ))}
            </ul>
        </nav>
    );
}
