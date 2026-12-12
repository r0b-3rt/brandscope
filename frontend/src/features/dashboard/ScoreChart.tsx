import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Dashboard } from "@/features/influencer/influencer";
import { formatDay, formatScore } from "@/shared/lib/format";
import { useI18n } from "@/shared/i18n/LanguageContext";
import Card, { CardLabel } from "@/shared/components/Card";

type Point = { label: string; score: number; title: string };

function Tip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
    if (!active || !payload?.length) return null;
    const p = payload[0].payload;
    return (
        <div className="rounded-xl bg-paper px-3 py-2 text-xs text-midnight shadow-lg">
            <p className="font-semibold">{formatScore(p.score)} / 10</p>
            <p className="text-midnight/70">{p.title}</p>
            <p className="text-midnight/50">{p.label}</p>
        </div>
    );
}

// Graficul notei: pe unde a urcat și pe unde a coborât, raport cu raport.
export default function ScoreChart({ history }: { history: Dashboard["scoreHistory"] }) {
    const { t } = useI18n();
    const data: Point[] = history.map(h => ({ label: formatDay(h.at), score: h.score, title: h.title }));
    // axa se strânge în jurul notelor, ca urcușurile și coborâșurile să se vadă (între 0 și 10, cel puțin 3 puncte)
    const scores = data.map(d => d.score);
    const lo = scores.length ? Math.max(0, Math.floor(Math.min(...scores)) - 1) : 0;
    const hi = scores.length ? Math.min(10, Math.max(Math.ceil(Math.max(...scores)) + 1, lo + 3)) : 10;
    const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

    return (
        <Card className="flex min-h-72 flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
                <div>
                    <CardLabel>{t.chart.title}</CardLabel>
                    <p className="mt-1 text-xs text-paper/50">{t.chart.subtitle}</p>
                </div>
            </div>

            {data.length === 0 ? (
                <div className="grid flex-1 place-items-center rounded-2xl border border-dashed border-paper/15 text-center text-sm text-paper/50">
                    {t.chart.empty}
                </div>
            ) : (
                <div className="min-h-56 flex-1">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: -20 }}>
                            <defs>
                                <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.35} />
                                    <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} stroke="rgba(245,245,240,0.1)" />
                            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "rgba(245,245,240,0.5)" }} />
                            <YAxis domain={[lo, hi]} ticks={ticks} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "rgba(245,245,240,0.5)" }} />
                            <Tooltip content={<Tip />} cursor={{ stroke: "rgba(245,245,240,0.25)" }} />
                            <Area
                                type="monotone"
                                dataKey="score"
                                stroke="var(--color-accent)"
                                strokeWidth={2.5}
                                fill="url(#scoreFill)"
                                dot={{ r: 5, fill: "var(--color-accent)", stroke: "var(--color-page)", strokeWidth: 2 }}
                                activeDot={{ r: 7, fill: "var(--color-paper)", stroke: "var(--color-accent)", strokeWidth: 2 }}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            )}
        </Card>
    );
}
