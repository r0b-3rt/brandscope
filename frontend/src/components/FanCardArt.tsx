import type { ReactNode } from "react";

// Ilustrații în linii pentru cărțile din evantaiul de la Contact: câte una pe carte, numerotate 01–09.
// Desenate cu aceeași culoare ca textul de pe hârtie (midnight), cu un singur accent.
const W = 300;
const H = 400;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const f = (n: number) => Math.round(n * 10) / 10;

// 1 · radar: arce concentrice și o rază de scanare
const Radar = () => (
    <>
        {range(7).map(i => (
            <circle key={i} cx={150} cy={250} r={28 + i * 26} strokeDasharray={i % 2 ? "2 7" : undefined} />
        ))}
        <path d="M150 250 L262 130" />
        <path d="M150 250 L150 66M150 250 L38 130" strokeDasharray="2 6" />
        <circle cx={226} cy={168} r={7} fill="var(--color-accent)" />
    </>
);

// 2 · valuri suprapuse
const Waves = () => (
    <>
        {range(15).map(i => {
            const y = 110 + i * 15;
            const a = 10 + Math.sin(i * 0.7) * 8;
            return <path key={i} d={`M24 ${y} C 80 ${f(y - a)}, 110 ${f(y + a)}, 150 ${y} S 230 ${f(y - a)}, 276 ${y}`} />;
        })}
    </>
);

// 3 · grilă de puncte, cu o zonă evidențiată
const Dots = () => (
    <>
        {range(10).flatMap(r =>
            range(7).map(c => {
                const hot = (c - 4) ** 2 + (r - 4) ** 2 <= 3;
                return <circle key={`${r}-${c}`} cx={42 + c * 36} cy={100 + r * 30} r={hot ? 6 : 2.4} fill={hot ? "var(--color-accent)" : "currentColor"} stroke={hot ? "currentColor" : "none"} />;
            }),
        )}
    </>
);

// 4 · bare cu hașurare, ca un grafic
const Bars = () => (
    <>
        {[70, 120, 95, 170, 140, 210].map((h, i) => {
            const x = 40 + i * 40;
            return (
                <g key={i}>
                    <rect x={x} y={330 - h} width={26} height={h} />
                    {range(Math.floor(h / 9)).map(k => (
                        <path key={k} d={`M${x} ${330 - k * 9 - 4} l26 -9`} strokeWidth={0.8} />
                    ))}
                </g>
            );
        })}
        <path d="M30 330 H274" />
        <circle cx={253} cy={108} r={7} fill="var(--color-accent)" />
    </>
);

// 5 · orbite înclinate
const Orbits = () => (
    <>
        {range(5).map(i => (
            <ellipse key={i} cx={150} cy={230} rx={116} ry={36 + i * 5} transform={`rotate(${-60 + i * 30} 150 230)`} />
        ))}
        <circle cx={150} cy={230} r={14} fill="var(--color-accent)" />
        <circle cx={246} cy={170} r={5} fill="currentColor" />
        <circle cx={62} cy={282} r={5} fill="currentColor" />
    </>
);

// 6 · spirală
const Spiral = () => {
    const pts = range(220).map(i => {
        const t = i / 12;
        const r = 4 + t * 6.4;
        return `${f(150 + Math.cos(t) * r)} ${f(235 + Math.sin(t) * r)}`;
    });
    return (
        <>
            <path d={`M${pts.join(" L")}`} />
            <circle cx={150} cy={235} r={5} fill="var(--color-accent)" />
        </>
    );
};

// 7 · diagonale cu un cerc care le taie
const Diagonals = () => (
    <>
        <clipPath id="fan-diag">
            <circle cx={150} cy={225} r={100} />
        </clipPath>
        {range(26).map(i => (
            <path key={i} d={`M${-40 + i * 16} 360 L${110 + i * 16} 90`} strokeWidth={i % 5 === 0 ? 1.6 : 0.8} />
        ))}
        <g clipPath="url(#fan-diag)" stroke="var(--color-accent)" strokeWidth={3}>
            {range(26).map(i => (
                <path key={i} d={`M${-40 + i * 16} 90 L${110 + i * 16} 360`} />
            ))}
        </g>
        <circle cx={150} cy={225} r={100} />
    </>
);

// 8 · curbe de nivel, ca pe o hartă
const Contours = () => (
    <>
        {range(9).map(i => {
            const k = 20 + i * 15;
            return <path key={i} d={`M${150 - k * 1.5} 235 C ${150 - k * 1.4} ${235 - k * 1.1}, ${150 + k * 0.2} ${235 - k * 1.5}, ${150 + k * 1.2} ${235 - k * 0.5} S ${150 + k * 1.1} ${235 + k * 1.2}, ${150 - k * 0.3} ${235 + k * 0.95} S ${150 - k * 1.6} ${235 + k * 0.6}, ${150 - k * 1.5} 235Z`} />;
        })}
        <circle cx={150} cy={232} r={6} fill="var(--color-accent)" />
    </>
);

// 9 · puls de semnal
const Pulse = () => (
    <>
        {range(4).map(r => (
            <path key={r} d={`M24 ${135 + r * 62} H92 l14 -34 l22 68 l18 -52 l12 18 H276`} strokeDasharray={r === 1 ? undefined : "3 6"} />
        ))}
        <path d="M24 197 H92 l14 -34 l22 68 l18 -52 l12 18 H276" />
        <circle cx={166} cy={197} r={7} fill="var(--color-accent)" />
    </>
);

const ART: (() => ReactNode)[] = [Radar, Waves, Dots, Bars, Orbits, Spiral, Diagonals, Contours, Pulse];

export default function FanCardArt({ index }: { index: number }) {
    const Art = ART[index % ART.length]!;
    const n = String(index + 1).padStart(2, "0");
    return (
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="size-full text-midnight" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
            <Art />
            {/* numărul cărții și un colț de reper */}
            <text x={22} y={50} fill="currentColor" stroke="none" fontSize={30} fontWeight={800} fontFamily="Syne, sans-serif" letterSpacing={-1}>
                {n}
            </text>
            <text x={278} y={50} fill="currentColor" stroke="none" fontSize={11} fontWeight={600} textAnchor="end" fontFamily="Montserrat, sans-serif" letterSpacing={2} opacity={0.5}>
                BRANDSCOPE
            </text>
            <path d="M22 66 H278" strokeWidth={0.8} opacity={0.35} />
            <path d="M22 372 H278" strokeWidth={0.8} opacity={0.35} />
            <text x={22} y={390} fill="currentColor" stroke="none" fontSize={9} fontWeight={600} fontFamily="Montserrat, sans-serif" letterSpacing={2} opacity={0.5}>
                {n} / 09
            </text>
        </svg>
    );
}
