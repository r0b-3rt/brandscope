import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef } from "react";
import { replayOnView } from "./replayOnView";
import { HERO_SPEED, REVEAL_HIDDEN, REVEAL_SHOWN } from "@/shared/lib/motion";
import ScribbleLink from "@/shared/components/ScribbleLink";
import { useAuth } from "@/features/auth/AuthContext";
import { useI18n } from "@/shared/i18n/LanguageContext";
import LanguageToggle from "@/shared/i18n/LanguageToggle";
import MobileMenu from "./MobileMenu";

gsap.registerPlugin(useGSAP);

// secțiunile paginii (ancore) + Login ultimul, care duce pe altă pagină
const linkClass = "text-paper/70 transition-colors hover:text-paper";

export default function HeroNav() {
    const ref = useRef<HTMLElement>(null);
    const { user } = useAuth();
    const { t } = useI18n();
    // dacă ești autentificat, „Login” devine „Contul meu”
    const links = [
        { label: t.nav.whatWeDo, href: "#ce-face" },
        { label: t.nav.how, href: "#cum-functioneaza" },
        { label: t.nav.contact, href: "#contact" },
        user ? { label: t.nav.account, to: "/cont" } : { label: t.nav.login, to: "/login" },
    ];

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
        <nav ref={ref} aria-label={t.nav.main} className="self-end sm:self-auto">
            {/* telefon și tabletă: hamburger */}
            <div data-nav-item className="lg:hidden">
                <MobileMenu items={links} />
            </div>
            {/* desktop: linkurile în rând */}
            <ul className="hidden flex-wrap items-center justify-end gap-x-4 gap-y-1 text-sm font-medium lg:flex lg:gap-x-5 xl:gap-x-6 xl:text-base">
                {links.map(l => (
                    <li key={l.href ?? l.to} data-nav-item>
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
                {/* RO / EN, în dreapta de Login */}
                <li data-nav-item>
                    <LanguageToggle />
                </li>
            </ul>
        </nav>
    );
}
