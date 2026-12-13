import type { ReactNode } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { tr } from "@/shared/i18n/tr";
import { formatNumber } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import type { FestivalStatus, HeatStand, LivePost, LiveTraffic, PostImpact } from "@/features/live/live";

// Bucățile comune ale live-ului (festival, brand, ambasador): harta de căldură, graficul de trafic cu postările,
// efectul unei postări și lista postărilor.

export const hhmm = (iso: string) =>
    new Intl.DateTimeFormat("ro-RO", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
export const dayHour = (iso: string) =>
    new Intl.DateTimeFormat("ro-RO", { timeZone: "Europe/Bucharest", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
export const pct = (v: number) => `${v >= 0 ? "+" : ""}${Math.round(v * 100)}%`;

export function StatusChip({ status }: { status: FestivalStatus }) {
    if (status === "LIVE") {
        return (
            <span className="inline-flex items-center gap-2 rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-300">
                <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex size-2 rounded-full bg-red-400" />
                </span>
                LIVE
            </span>
        );
    }
    return (
        <span className="rounded-full bg-paper/10 px-3 py-1 text-xs font-semibold text-paper/70">
            {status === "UPCOMING" ? tr("Urmează", "Upcoming") : tr("S-a încheiat", "Ended")}
        </span>
    );
}

export function Metric({ label, value, hint, dark }: { label: string; value: ReactNode; hint?: ReactNode; dark?: boolean }) {
    return (
        <div className={`rounded-2xl px-4 py-3 ${dark ? "bg-accent text-midnight" : "bg-paper/5"}`}>
            <p className={`text-xs ${dark ? "text-midnight/70" : "text-paper/50"}`}>{label}</p>
            <p className="mt-1 font-heading text-2xl font-extrabold leading-none tabular-nums">{value}</p>
            {hint && <p className={`mt-1.5 text-xs ${dark ? "text-midnight/70" : "text-paper/50"}`}>{hint}</p>}
        </div>
    );
}

/** Harta festivalului: fiecare stand la poziția lui, cu un cerc cu atât mai mare și mai aprins cu cât e mai aglomerat. */
export function Heatmap({ stands, windowMinutes }: { stands: HeatStand[]; windowMinutes: number }) {
    if (!stands.length) {
        return (
            <div className="grid aspect-[16/10] place-items-center rounded-2xl border border-dashed border-paper/15 text-sm text-paper/50">
                {tr("Festivalul nu are încă standuri.", "The festival has no booths yet.")}
            </div>
        );
    }
    return (
        <div
            className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-paper/10 bg-paper/[0.03]"
            style={{ backgroundImage: "linear-gradient(rgba(245,245,240,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(245,245,240,0.05) 1px, transparent 1px)", backgroundSize: "10% 10%" }}
            role="img"
            aria-label={tr(`Harta traficului din ultimele ${windowMinutes} minute`, `Traffic map, last ${windowMinutes} minutes`)}
        >
            {stands.map(s => {
                const size = 36 + s.intensity * 84;
                return (
                    <div key={s.standId} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}>
                        <div
                            className="rounded-full transition-all duration-700"
                            style={{
                                width: size, height: size,
                                background: `radial-gradient(circle, rgba(116,255,65,${0.25 + s.intensity * 0.55}) 0%, rgba(116,255,65,0) 70%)`,
                            }}
                        />
                        <div className={`absolute left-1/2 top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${s.online ? "bg-accent" : "bg-paper/40"} ${s.mine ? "ring-4 ring-paper" : ""}`} />
                        <div className="absolute left-1/2 top-[calc(50%+14px)] -translate-x-1/2 whitespace-nowrap rounded-lg bg-page/80 px-2 py-1 text-center text-[11px] leading-tight backdrop-blur">
                            <p className={`font-semibold ${s.mine ? "text-accent" : ""}`}>{s.name}</p>
                            <p className="tabular-nums text-paper/60">
                                {formatNumber(Math.round(s.perHour))}
                                {tr("/oră", "/h")}
                                {!s.online && ` · ${tr("offline", "offline")}`}
                            </p>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

/** Traficul total pe intervale, cu o linie verticală la fiecare postare a unui ambasador. */
export function TrafficChart({ traffic, empty }: { traffic: LiveTraffic | null; empty: string }) {
    const points = (traffic?.total ?? []).map(p => ({ at: new Date(p.at).getTime(), estimate: p.estimate }));
    if (!points.some(p => p.estimate > 0)) {
        return <div className="grid min-h-56 place-items-center rounded-2xl border border-dashed border-paper/15 px-6 text-center text-sm text-paper/50">{empty}</div>;
    }
    const first = points[0]!.at;
    const last = points.at(-1)!.at;
    const posts = (traffic?.posts ?? []).filter(p => {
        const t = new Date(p.at).getTime();
        return t >= first && t <= last;
    });
    return (
        <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={points} margin={{ top: 18, right: 16, bottom: 0, left: -10 }}>
                    <defs>
                        <linearGradient id="liveFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="rgba(245,245,240,0.1)" />
                    <XAxis dataKey="at" type="number" scale="time" domain={[first, last]} tickFormatter={v => hhmm(new Date(v).toISOString())} tickLine={false} axisLine={false} minTickGap={32} tick={{ fontSize: 12, fill: "rgba(245,245,240,0.5)" }} />
                    <YAxis tickLine={false} axisLine={false} width={44} tick={{ fontSize: 12, fill: "rgba(245,245,240,0.5)" }} />
                    {posts.map(p => (
                        <ReferenceLine
                            key={p.submissionId}
                            x={new Date(p.at).getTime()}
                            stroke="rgba(245,245,240,0.6)"
                            strokeDasharray="4 4"
                            label={{ value: `▶ ${p.creatorName ?? ""}`, position: "top", fill: "rgba(245,245,240,0.8)", fontSize: 11 }}
                        />
                    ))}
                    <Tooltip
                        cursor={{ stroke: "rgba(245,245,240,0.25)" }}
                        content={({ active, payload }) =>
                            active && payload?.length ? (
                                <div className="rounded-xl bg-paper px-3 py-2 text-xs text-midnight shadow-lg">
                                    <p className="font-semibold">
                                        {formatNumber(Math.round(payload[0].payload.estimate))} {tr("persoane (estimare)", "people (estimate)")}
                                    </p>
                                    <p className="text-midnight/60">{hhmm(new Date(payload[0].payload.at).toISOString())}</p>
                                </div>
                            ) : null
                        }
                    />
                    <Area type="monotone" dataKey="estimate" stroke="var(--color-accent)" strokeWidth={2.5} fill="url(#liveFill)" dot={false} isAnimationActive={false} />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}

/** „180 → 420 /oră · +133%”, cu „provizoriu” cât n-au trecut cele 3 ore. */
export function ImpactLine({ impact, label }: { impact: PostImpact | null; label: string }) {
    if (!impact) return <p className="text-xs text-paper/40">{label}: {tr("încă fără date (apare la 10 minute după postare)", "no data yet (appears 10 minutes after posting)")}</p>;
    const up = (impact.change ?? 0) >= 0;
    return (
        <p className="text-xs text-paper/60">
            {label}:{" "}
            <span className="tabular-nums text-paper">
                {formatNumber(Math.round(impact.beforePerHour))} → {formatNumber(Math.round(impact.afterPerHour))}
            </span>{" "}
            {tr("oameni/oră", "people/h")}
            {impact.change !== null && <span className={`ml-1.5 font-semibold tabular-nums ${up ? "text-accent" : "text-red-300"}`}>{pct(impact.change)}</span>}
            {!impact.final && <span className="ml-1.5 rounded-full bg-paper/10 px-1.5 py-0.5 text-[10px]">{tr(`provizoriu, ${impact.afterMinutes} min`, `provisional, ${impact.afterMinutes} min`)}</span>}
        </p>
    );
}

/** Postările ambasadorilor, fiecare cu efectul la standul brandului și pe tot festivalul. */
export function PostList({ posts, empty }: { posts: LivePost[]; empty: string }) {
    if (!posts.length) return <p className="text-sm text-paper/50">{empty}</p>;
    return (
        <ul className="flex flex-col divide-y divide-paper/10">
            {posts.map(p => (
                <li key={p.submissionId} className="flex flex-wrap items-start justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">
                            {p.creator.name}
                            <span className="font-normal text-paper/50"> · {p.brand.name} · </span>
                            <a href={p.url} target="_blank" rel="noreferrer" className="font-normal underline decoration-paper/30 underline-offset-2 hover:text-accent">
                                {PLATFORM_LABEL[p.platform]}
                            </a>
                        </p>
                        <p className="mb-1 text-xs text-paper/50">
                            {dayHour(p.postedAt)} · {p.campaign.title}
                            {p.views !== null && ` · ${formatNumber(p.views)} ${tr("vizualizări", "views")}`}
                        </p>
                        <ImpactLine impact={p.impact.atStand} label={p.stands.length ? `${tr("La stand", "At the booth")} (${p.stands.map(s => s.name).join(", ")})` : tr("La stand", "At the booth")} />
                        <ImpactLine impact={p.impact.atFestival} label={tr("Tot festivalul", "Whole festival")} />
                    </div>
                    {p.impact.atStand?.change != null && (
                        <span className={`shrink-0 rounded-full px-3 py-1 font-heading text-lg font-extrabold tabular-nums ${p.impact.atStand.change >= 0 ? "bg-accent text-midnight" : "bg-red-500/20 text-red-200"}`}>
                            {pct(p.impact.atStand.change)}
                        </span>
                    )}
                </li>
            ))}
        </ul>
    );
}

export const ESTIMATE_NOTE = () =>
    tr("Estimare din semnale Bluetooth (telefoanele își pot schimba adresa), nu un număr exact de persoane. Un clip e un posibil factor, nu o cauză dovedită.",
        "An estimate from Bluetooth signals (phones may change their address), not an exact head count. A clip is a possible factor, not a proven cause.");
