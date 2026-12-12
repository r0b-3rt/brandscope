import { useRef } from "react";
import type { PointerEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";

// `to` = link intern (React Router), `href` = link extern sau mailto:, `onClick` = buton (fără navigare)
// `dark` = varianta pentru fundal deschis (ex. cardul de la creare cont): același buton, cu fundal închis
type Props = { to?: string; href?: string; onClick?: () => void; dark?: boolean; children: ReactNode; className?: string };

const MAX = 2.5; // deplasarea maximă a butonului, în px
const MAX_TEXT = 1.5; // deplasarea maximă a textului, în px

// Buton transparent: se mișcă spre cursor pe OX/OY, iar un arc îngust din border se aprinde în direcția cursorului.
export default function MagneticButton({ to, href, onClick, dark, children, className = "" }: Props) {
    const ref = useRef<HTMLAnchorElement & HTMLButtonElement>(null);
    const textRef = useRef<HTMLSpanElement>(null);

    const onMove = (e: PointerEvent<HTMLElement>) => {
        if (e.pointerType !== "mouse") return;
        const el = ref.current!;
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);

        // poziția cursorului față de centru, normalizată la -1..1, înmulțită cu deplasarea maximă
        const nx = Math.max(-1, Math.min(1, dx / (r.width / 2)));
        const ny = Math.max(-1, Math.min(1, dy / (r.height / 2)));

        gsap.to(el, { x: nx * MAX, y: ny * MAX, duration: 0.4, ease: "power3.out", overwrite: "auto" });
        gsap.to(textRef.current, { x: nx * MAX_TEXT, y: ny * MAX_TEXT, duration: 0.4, ease: "power3.out", overwrite: "auto" });

        // conic-gradient pornește de sus (0deg) și merge în sensul acelor de ceasornic
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        el.style.setProperty("--angle", `${angle}deg`);
    };

    const onLeave = () => {
        gsap.to([ref.current, textRef.current], { x: 0, y: 0, duration: 0.7, ease: "elastic.out(1, 0.5)", overwrite: "auto" });
    };

    const cls = `magnetic relative inline-flex h-14 items-center justify-center rounded-xl border px-8 text-base font-medium text-paper backdrop-blur-md transition-colors hover:z-10 ${
        dark ? "border-midnight bg-midnight hover:bg-black" : "border-white/15 bg-white/5 hover:bg-white/10"
    } ${className}`;
    const inner = (
        <>
            <span aria-hidden="true" className="edge-glow" />
            <span ref={textRef} className="relative">
                {children}
            </span>
        </>
    );

    return onClick ? (
        <button ref={ref} type="button" onClick={onClick} onPointerMove={onMove} onPointerLeave={onLeave} className={cls}>
            {inner}
        </button>
    ) : href ? (
        <a ref={ref} href={href} onPointerMove={onMove} onPointerLeave={onLeave} className={cls}>
            {inner}
        </a>
    ) : (
        <Link ref={ref} to={to ?? "/"} onPointerMove={onMove} onPointerLeave={onLeave} className={cls}>
            {inner}
        </Link>
    );
}
