import { useEffect, useRef } from "react";
import gsap from "gsap";

// Elementele pe care cursorul „se aprinde” (devine romb mai mare)
const INTERACTIVE = 'a, button, [role="button"], [role="tab"], summary, label, select, .cursor-pointer';
// Câmpurile de text păstrează cursorul nativ (se vede caretul și poți selecta textul)
const TEXT_FIELD = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea';

// Cursorul site-ului: doar un plus, exact sub vârful mouse-ului.
// La click, din locul apăsat sar câțiva pixeli mici, aruncați la întâmplare în jur („splash”).
export default function CustomCursor() {
    const root = useRef<HTMLDivElement>(null);
    const plus = useRef<HTMLDivElement>(null);

    useEffect(() => {
        // doar pe dispozitive cu mouse; pe telefon rămâne tactil, fără cursor
        if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const html = document.documentElement;
        const r = root.current!;
        const pl = plus.current!;

        html.classList.add("has-custom-cursor");
        gsap.set(pl, { xPercent: -50, yPercent: -50 });
        gsap.set(r, { autoAlpha: 0 });

        const plusX = gsap.quickTo(pl, "x", { duration: 0.06, ease: "power3.out" });
        const plusY = gsap.quickTo(pl, "y", { duration: 0.06, ease: "power3.out" });

        let shown = false;
        let hovering = false;
        // urma: un pixel din când în când, abia după ce mouse-ul a parcurs ceva distanță
        let lastX = 0;
        let lastY = 0;
        let active = 0;
        const TRAIL_EVERY = 34; // px parcurși între doi pixeli
        const TRAIL_MAX = 8; // cel mult atâția pixeli în același timp

        const setHover = (on: boolean) => {
            if (on === hovering) return;
            hovering = on;
            // pe element interactiv: plusul crește și se rotește, devenind „×”
            gsap.to(pl, { scale: on ? 1.6 : 1, rotation: on ? 45 : 0, duration: 0.3, ease: "back.out(2)", overwrite: "auto" });
        };

        const onMove = (e: PointerEvent) => {
            if (e.pointerType !== "mouse") return;
            if (!shown) {
                // prima mișcare: apare direct la mouse, fără să alunece din colț
                gsap.set(pl, { x: e.clientX, y: e.clientY });
                lastX = e.clientX;
                lastY = e.clientY;
                gsap.to(r, { autoAlpha: 1, duration: 0.2 });
                shown = true;
            }
            plusX(e.clientX);
            plusY(e.clientY);

            if (!reduced && !hovering && Math.hypot(e.clientX - lastX, e.clientY - lastY) > TRAIL_EVERY) {
                lastX = e.clientX;
                lastY = e.clientY;
                if (active < TRAIL_MAX && Math.random() < 0.7) {
                    active++;
                    trailPixel(e.clientX, e.clientY, () => active--);
                }
            }
        };

        const onOver = (e: PointerEvent) => {
            const t = e.target as Element | null;
            if (!t?.closest) return;
            // peste un câmp de text apare cursorul nativ, cel personalizat se ascunde
            const text = !!t.closest(TEXT_FIELD);
            gsap.to(r, { autoAlpha: text ? 0 : 1, duration: 0.15, overwrite: "auto" });
            setHover(!text && !!t.closest(INTERACTIVE));
        };

        const onDown = (e: PointerEvent) => {
            if (e.pointerType !== "mouse") return;
            gsap.to(pl, { scale: hovering ? 1.2 : 0.7, duration: 0.12, ease: "power2.out", overwrite: "auto" });
            if (!reduced) splash(e.clientX, e.clientY);
        };
        const onUp = () => {
            gsap.to(pl, { scale: hovering ? 1.6 : 1, duration: 0.35, ease: "back.out(2.5)", overwrite: "auto" });
        };
        const onLeave = () => {
            gsap.to(r, { autoAlpha: 0, duration: 0.2 });
            shown = false;
        };

        window.addEventListener("pointermove", onMove, { passive: true });
        document.addEventListener("pointerover", onOver, { passive: true });
        window.addEventListener("pointerdown", onDown, { passive: true });
        window.addEventListener("pointerup", onUp, { passive: true });
        document.documentElement.addEventListener("mouseleave", onLeave);

        return () => {
            html.classList.remove("has-custom-cursor");
            window.removeEventListener("pointermove", onMove);
            document.removeEventListener("pointerover", onOver);
            window.removeEventListener("pointerdown", onDown);
            window.removeEventListener("pointerup", onUp);
            document.documentElement.removeEventListener("mouseleave", onLeave);
        };
    }, []);

    return (
        <div ref={root} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[9999] mix-blend-difference">
            <div ref={plus} className="absolute left-0 top-0 size-5">
                <span className="absolute left-0 top-1/2 h-[1.5px] w-full -translate-y-1/2 bg-white" />
                <span className="absolute left-1/2 top-0 h-full w-[1.5px] -translate-x-1/2 bg-white" />
            </div>
        </div>
    );
}

// Splash-ul de la click: pixeli mici, aruncați la întâmplare în jurul locului apăsat (unghi, distanță, mărime și durată diferite)
function splash(x: number, y: number) {
    const layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:0;height:0;pointer-events:none;z-index:9998`;
    document.body.appendChild(layer);

    const tl = gsap.timeline({ onComplete: () => layer.remove() });
    const N = 16 + Math.floor(Math.random() * 7);
    for (let i = 0; i < N; i++) {
        const px = document.createElement("span");
        const size = 2 + Math.floor(Math.random() * 4); // 2–5 px
        // o parte din pixeli sunt albi, restul în accent
        const color = Math.random() < 0.7 ? "var(--color-accent)" : "#fff";
        px.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;background:${color};transform:translate(-50%,-50%)`;
        layer.appendChild(px);

        const angle = Math.random() * Math.PI * 2;
        const dist = 12 + Math.random() * 62;
        tl.to(
            px,
            {
                x: Math.cos(angle) * dist,
                y: Math.sin(angle) * dist + Math.random() * 14, // o mică cădere
                autoAlpha: 0,
                duration: 0.35 + Math.random() * 0.45,
                ease: "power3.out",
            },
            Math.random() * 0.05,
        );
    }
}

// Un pixel din urma cursorului: apare în urma lui, e aruncat puțin într-o parte, coboară ușor și se stinge
function trailPixel(x: number, y: number, done: () => void) {
    const px = document.createElement("span");
    const size = 2 + Math.floor(Math.random() * 2); // 2–3 px
    const color = Math.random() < 0.6 ? "var(--color-accent)" : "#fff";
    px.setAttribute("aria-hidden", "true");
    px.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:${size}px;height:${size}px;background:${color};pointer-events:none;z-index:9997;transform:translate(-50%,-50%)`;
    document.body.appendChild(px);

    const angle = Math.random() * Math.PI * 2;
    const dist = 8 + Math.random() * 18;
    gsap.to(px, {
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist + 8 + Math.random() * 10,
        autoAlpha: 0,
        duration: 0.5 + Math.random() * 0.4,
        ease: "power2.out",
        onComplete: () => {
            px.remove();
            done();
        },
    });
}
