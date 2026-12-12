import { useRef } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";

type Props = {
    children: ReactNode;
    to?: string; // link intern (React Router)
    href?: string; // ancoră în pagină
    className?: string;
    scribbleClass?: string; // culoarea liniilor desenate
};

const H = 12; // înălțimea zonei de desen, în px

// Un număr aleator între a și b
const rand = (a: number, b: number) => a + Math.random() * (b - a);

// Desenează o linie ondulată, diferită de fiecare dată: puncte alternând sus/jos, unite lin
function scribblePath(w: number, amp: number, y0: number) {
    const n = Math.floor(rand(5, 9));
    const pts: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
        const x = i === 0 ? 0 : i === n ? w : (w * i) / n + rand(-5, 5);
        pts.push([x, y0 + (i % 2 ? 1 : -1) * amp * rand(0.35, 1) + rand(-1, 1)]);
    }
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i][0] + pts[i + 1][0]) / 2;
        const my = (pts[i][1] + pts[i + 1][1]) / 2;
        d += ` Q${pts[i][0]} ${pts[i][1]} ${mx} ${my}`;
    }
    const last = pts[pts.length - 1];
    return `${d} L${last[0]} ${last[1]}`;
}

// Link care la hover: crește puțin, se înclină și se subliniază cu o linie desenată aleatoriu, pe toată lungimea lui.
export default function ScribbleLink({ children, to, href, className = "", scribbleClass = "text-accent" }: Props) {
    const textRef = useRef<HTMLSpanElement>(null);
    const svgRef = useRef<SVGSVGElement>(null);
    const p1 = useRef<SVGPathElement>(null);

    const enter = (e: React.PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        const text = textRef.current!;
        const svg = svgRef.current!;
        const paths = [p1.current!];
        const w = text.offsetWidth;

        svg.setAttribute("viewBox", `0 0 ${w} ${H}`);
        paths[0].setAttribute("d", scribblePath(w, 3.2, H / 2));

        gsap.killTweensOf([text, ...paths]);
        paths.forEach(p => {
            const len = p.getTotalLength();
            gsap.set(p, { strokeDasharray: len, strokeDashoffset: len, opacity: 1 });
        });

        // unghi aleatoriu, cu + sau cu −, diferit la fiecare hover (între 1,5° și 3,5°)
        const angle = (Math.random() < 0.5 ? -1 : 1) * rand(1.5, 3.5);
        gsap.to(text, { scale: 1.05, rotation: angle, duration: 0.45, ease: "back.out(2.2)" });
        gsap.to(paths[0], { strokeDashoffset: 0, duration: 0.4, ease: "power2.out" });
    };

    const leave = () => {
        const paths = [p1.current!];
        gsap.killTweensOf([textRef.current, ...paths]);
        gsap.to(textRef.current, { scale: 1, rotation: 0, duration: 0.7, ease: "elastic.out(1, 0.5)" });
        gsap.to(paths, { opacity: 0, duration: 0.2, ease: "power1.out" });
    };

    const inner = (
        <>
            <span ref={textRef} className="relative inline-block origin-center">
                {children}
                <svg
                    ref={svgRef}
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-0 top-full mt-0 w-full overflow-visible ${scribbleClass}`}
                    height={H}
                    preserveAspectRatio="none"
                >
                    <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                        <path ref={p1} strokeWidth="2" opacity="0" />
                    </g>
                </svg>
            </span>
        </>
    );

    const props = { onPointerEnter: enter, onPointerLeave: leave, className };
    return to ? (
        <Link to={to} {...props}>
            {inner}
        </Link>
    ) : (
        <a href={href} {...props}>
            {inner}
        </a>
    );
}
