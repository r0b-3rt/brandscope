import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import MagneticButton from "@/features/landing/hero/MagneticButton";
import { useI18n } from "@/shared/i18n/LanguageContext";
import type { Role } from "@/features/auth/auth";

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const ACCENT = "var(--color-accent)";

// Influencer: un clip. Cadru cu „play”, unde de sunet dedesubt și orbite în jur.
function ClipArt() {
    return (
        // puțin mai mic și mai sus decât centrul, ca să nu urce peste textul de jos și nici peste titlu
        <g transform="translate(0 -12) translate(150 190) scale(0.82) translate(-150 -190)">
            {range(5).map(i => (
                <ellipse key={i} cx={150} cy={190} rx={128} ry={34 + i * 6} transform={`rotate(${-50 + i * 25} 150 190)`} opacity={0.5} />
            ))}
            <rect x={96} y={96} width={108} height={188} rx={14} fill="rgba(255,255,255,0.06)" strokeWidth={2} />
            <path d="M128 168 L176 190 L128 212 Z" fill={ACCENT} strokeWidth={2} />
            <path d="M120 112 H180" strokeWidth={2.4} />
            {range(9).map(i => {
                const h = [8, 16, 10, 24, 14, 28, 12, 20, 9][i]!;
                return <path key={i} d={`M${112 + i * 9.5} ${256 - h / 2} V${256 + h / 2}`} strokeWidth={2.4} />;
            })}
            <circle cx={256} cy={118} r={6} fill="currentColor" stroke="none" />
            <circle cx={44} cy={262} r={5} fill={ACCENT} />
        </g>
    );
}

// Brand: ținta și rezultatul. Inele concentrice cu vizor, bare hașurate care cresc și un punct accent pe vârf.
function BrandArt() {
    return (
        // mai mic și mai sus, ca să nu urce peste textul și butonul de jos
        <g transform="translate(0 -12) translate(150 170) scale(0.9) translate(-150 -170)">
            {range(6).map(i => (
                <circle key={i} cx={150} cy={170} r={24 + i * 22} strokeDasharray={i % 2 ? "2 6" : undefined} opacity={i === 5 ? 0.5 : 1} />
            ))}
            <path d="M150 28 V312 M8 170 H292" opacity={0.35} />
            {[44, 74, 108, 148].map((h, i) => {
                const x = 84 + i * 36;
                return (
                    <g key={i}>
                        <rect x={x} y={286 - h} width={24} height={h} fill="rgba(255,255,255,0.06)" />
                        {range(Math.floor(h / 8)).map(k => (
                            <path key={k} d={`M${x} ${286 - k * 8 - 3} l24 -8`} strokeWidth={0.8} />
                        ))}
                    </g>
                );
            })}
            <path d="M70 286 H240" strokeWidth={2} />
            <circle cx={240} cy={136} r={8} fill={ACCENT} strokeWidth={2} />
        </g>
    );
}

const FACE = "absolute inset-0 flex flex-col justify-between overflow-hidden rounded-2xl border border-white/15 bg-neutral-900 p-6 text-paper [backface-visibility:hidden] sm:p-8";

// Una dintre cele două fețe ale cardului: ilustrația tipului de cont ales și, jos, trecerea la celălalt tip.
function Face({ role, active, onSwitch }: { role: Role; active: boolean; onSwitch: (r: Role) => void }) {
    const { t } = useI18n();
    const other: Role = role === "influencer" ? "sponsor" : "influencer";
    const Art = role === "influencer" ? ClipArt : BrandArt;

    return (
        <div className={FACE} aria-hidden={!active} style={role === "sponsor" ? { transform: "rotateY(180deg)" } : undefined}>
            <svg
                viewBox="0 0 300 400"
                preserveAspectRatio="xMidYMid slice"
                aria-hidden="true"
                className="absolute inset-0 size-full"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.4}
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                <g opacity={0.7}>
                    <Art />
                </g>
            </svg>

            <h2 className="relative max-w-xs font-heading text-3xl font-extrabold leading-[1.05] tracking-tighter sm:text-4xl">
                {t.signup.card.title}
                <span className="text-accent">.</span>
            </h2>

            <div className="relative flex flex-col gap-5">
                <div className="flex flex-col gap-3">
                    <p className="text-sm font-medium text-paper/70">{t.signup.card.question[other]}</p>
                    <MagneticButton onClick={() => active && onSwitch(other)} className="w-full">
                        {t.signup.card.switchTo[other]} <span className="text-accent">↗</span>
                    </MagneticButton>
                </div>

                <p className="text-sm text-paper/60">
                    {t.signup.card.festivalQuestion} {t.login.festival}{" "}
                    <a href="mailto:brandscope2026@gmail.com" tabIndex={active ? 0 : -1} className="font-medium text-paper underline underline-offset-4 transition-colors hover:text-accent">
                        {t.login.writeUs}
                    </a>
                </p>
            </div>
        </div>
    );
}

// Cardul de lângă formular are două fețe: influencer și brand. La schimbarea tipului de cont se rotește 180° și arată cealaltă față.
export default function SignupCard({ role, onSwitch }: { role: Role; onSwitch: (r: Role) => void }) {
    const spinner = useRef<HTMLDivElement>(null);
    const first = useRef(true);

    useLayoutEffect(() => {
        const to = role === "influencer" ? 0 : 180;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (first.current || reduced) {
            first.current = false;
            gsap.set(spinner.current, { rotationY: to });
            return;
        }
        gsap.to(spinner.current, { rotationY: to, duration: 1.2, ease: "power2.inOut", overwrite: true });
    }, [role]);

    return (
        <div className="relative min-h-[28rem] [perspective:1800px] lg:h-full">
            <div ref={spinner} className="absolute inset-0 [transform-style:preserve-3d]">
                <Face role="influencer" active={role === "influencer"} onSwitch={onSwitch} />
                <Face role="sponsor" active={role === "sponsor"} onSwitch={onSwitch} />
            </div>
        </div>
    );
}
