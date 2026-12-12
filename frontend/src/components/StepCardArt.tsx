// Ilustrații în linii pentru cardul „Ce face?”: câte una pentru fiecare pas (detecție, date, raport).
// Zona din mijloc rămâne liberă, pentru numărul mare. Culoarea e cea a textului de pe hârtie, cu un accent.
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const ACCENT = "var(--color-accent)";

// 01 · detecție: vizor de cameră, casete în jurul brandului și o bară de timp cu marcajul „0:03”
function Detect() {
    return (
        <>
            {/* colțurile vizorului */}
            {[
                "M28 70 V40 H58",
                "M242 40 H272 V70",
                "M28 330 V360 H58",
                "M242 360 H272 V330",
            ].map(d => (
                <path key={d} d={d} strokeWidth={2.4} />
            ))}
            {/* casetele de detecție */}
            <rect x={52} y={92} width={92} height={52} rx={4} strokeDasharray="5 4" />
            <rect x={52} y={78} width={58} height={14} fill={ACCENT} />
            <text x={57} y={89} fontSize={9} fontWeight={700} fill="currentColor" stroke="none" fontFamily="Montserrat, sans-serif" letterSpacing={1}>
                LOGO 98%
            </text>
            <rect x={178} y={262} width={74} height={44} rx={4} strokeDasharray="5 4" />
            <rect x={178} y={248} width={50} height={14} />
            <text x={183} y={259} fontSize={9} fontWeight={700} fill="currentColor" stroke="none" fontFamily="Montserrat, sans-serif" letterSpacing={1}>
                COD ✓
            </text>
            {/* cruce de vizare */}
            <path d="M150 20 V34 M150 366 V380 M14 200 H28 M272 200 H286" />
            {/* linii de scanare */}
            {range(5).map(i => (
                <path key={i} d={`M64 ${118 + i * 8} H${132 - i * 4}`} strokeWidth={0.7} opacity={0.5} />
            ))}
            {/* bara de timp */}
            <path d="M44 336 H256" strokeWidth={1} />
            <path d="M44 330 V342 M256 330 V342" />
            <circle cx={104} cy={336} r={6} fill={ACCENT} />
            <text x={104} y={354} fontSize={9} fontWeight={700} textAnchor="middle" fill="currentColor" stroke="none" fontFamily="Montserrat, sans-serif">
                0:03
            </text>
        </>
    );
}

// 02 · date: arce de semnal de la un senzor și o serie de trafic cu zona de sub ea hașurată
function Data() {
    const pts = [0, 14, 8, 30, 22, 52, 40, 36, 68, 60, 88, 74];
    const x = (i: number) => 36 + (i * 228) / 11;
    const line = range(12).map(i => `${x(i)} ${f(350 - (pts[i] ?? 0) * 0.95)}`);
    return (
        <>
            {/* semnal WiFi / BLE */}
            {range(4).map(i => (
                <path key={i} d={`M${240 - (16 + i * 14)} 84 a ${16 + i * 14} ${16 + i * 14} 0 0 1 ${16 + i * 14} ${-(16 + i * 14)}`} strokeDasharray={i % 2 ? "2 5" : undefined} />
            ))}
            <circle cx={240} cy={84} r={6} fill={ACCENT} />
            {/* puncte de trafic */}
            {range(6).map(r =>
                range(4).map(c => <circle key={`${r}${c}`} cx={40 + c * 16} cy={52 + r * 16} r={1.6} fill="currentColor" stroke="none" opacity={0.6} />),
            )}
            {/* seria de trafic */}
            <path d={`M${line.join(" L")}`} strokeWidth={2} />
            {range(26).map(i => (
                <path key={i} d={`M${36 + i * 9} 352 V${f(350 - (pts[Math.min(11, Math.floor(i / 2.4))] ?? 0) * 0.95 + 6)}`} strokeWidth={0.6} opacity={0.55} />
            ))}
            <path d="M32 352 H268" />
            <circle cx={x(9)} cy={350 - 60 * 0.95} r={6} fill={ACCENT} />
            <path d={`M${x(9)} ${350 - 60 * 0.95 - 8} V272`} strokeDasharray="2 4" />
            <text x={x(9)} y={264} fontSize={9} fontWeight={700} textAnchor="middle" fill="currentColor" stroke="none" fontFamily="Montserrat, sans-serif" letterSpacing={1}>
                +60/H
            </text>
        </>
    );
}
const f = (n: number) => Math.round(n * 10) / 10;

// 03 · raport: inel cu nota, rânduri de checklist și bare mici
function Report() {
    const R = 52;
    const C = 2 * Math.PI * R;
    return (
        <>
            <rect x={36} y={32} width={228} height={336} rx={10} strokeWidth={1} opacity={0.5} />
            {/* inelul notei */}
            <circle cx={104} cy={104} r={R} opacity={0.3} />
            <circle cx={104} cy={104} r={R} strokeWidth={5} strokeDasharray={`${C * 0.84} ${C}`} transform="rotate(-90 104 104)" stroke={ACCENT} />
            <circle cx={104} cy={104} r={R} strokeWidth={1} strokeDasharray={`${C * 0.84} ${C}`} transform="rotate(-90 104 104)" />
            <text x={104} y={112} fontSize={24} fontWeight={800} textAnchor="middle" fill="currentColor" stroke="none" fontFamily="Syne, sans-serif">
                8,4
            </text>
            {/* mini bare */}
            {[26, 40, 18, 52].map((h, i) => (
                <rect key={i} x={188 + i * 16} y={140 - h} width={10} height={h} />
            ))}
            <path d="M184 140 H252" />
            {/* checklist */}
            {range(4).map(i => {
                const y = 270 + i * 24;
                return (
                    <g key={i}>
                        <rect x={56} y={y - 9} width={13} height={13} rx={3} fill={i === 3 ? "none" : ACCENT} />
                        {i !== 3 && <path d={`M59 ${y - 3} l3 3 l5 -7`} strokeWidth={1.6} />}
                        <path d={`M82 ${y - 2} H${200 - i * 14}`} strokeWidth={1.2} />
                    </g>
                );
            })}
        </>
    );
}

const ART = { detect: Detect, data: Data, report: Report };

export default function StepCardArt({ kind }: { kind: keyof typeof ART }) {
    const Art = ART[kind];
    return (
        <svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full text-midnight" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round">
            <g opacity={0.7}>
                <Art />
            </g>
        </svg>
    );
}
