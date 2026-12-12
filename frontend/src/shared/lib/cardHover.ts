import type { PointerEvent } from "react";
import gsap from "gsap";

// Hover comun pentru chenare: arcul luminos urmărește cursorul (`.edge-glow` din index.css) și chenarul crește la 103%.
// Se pun pe un element cu clasele `magnetic relative` și un copil `<span className="edge-glow" />`.

export function aimGlow(e: PointerEvent<HTMLElement>) {
    if (e.pointerType !== "mouse") return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    el.style.setProperty("--angle", `${(Math.atan2(dy, dx) * 180) / Math.PI + 90}deg`);
}

// GSAP, nu CSS: GSAP scrie propriul `scale` pe element și l-ar suprascrie pe cel din CSS
export function grow(e: PointerEvent<HTMLElement>, to: number) {
    if (e.pointerType !== "mouse") return;
    gsap.to(e.currentTarget, { scale: to, duration: 0.35, ease: "power2.out", overwrite: "auto" });
}

export const hoverProps = {
    onPointerMove: aimGlow,
    onPointerEnter: (e: PointerEvent<HTMLElement>) => grow(e, 1.03),
    onPointerLeave: (e: PointerEvent<HTMLElement>) => grow(e, 1),
};
