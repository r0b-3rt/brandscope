import { useCallback, useEffect, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Card, { CardLabel } from "@/shared/components/Card";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import SponsorShell from "@/shared/layout/SponsorShell";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { errorMessage } from "@/shared/lib/api";
import { formatMoney, formatNumber } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import { getFestivalBrands, getFestivalDashboard, getFestivalPosts, getFestivalTraffic } from "@/features/festival/festival";
import type { FestivalBrand, FestivalDashboard, FestivalPost, FestivalTraffic } from "@/features/festival/festival";

const MIN_SKELETON_MS = 700;

type Data = { dash: FestivalDashboard; brands: FestivalBrand[]; posts: FestivalPost[]; traffic: FestivalTraffic | null };

const hhmm = (iso: string) => new Intl.DateTimeFormat("ro-RO", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

// Dashboard-ul festivalului, în aceeași structură ca al brandului: cifrele festivalului, graficul de trafic de la standuri,
// influencerii care au postat, iar dedesubt tabelul brandurilor (stand, campanii, influenceri și de unde postează, trafic, taxă).
export default function FestivalDashboardPage() {
    const { t } = useI18n();
    const [data, setData] = useState<Data | null>(null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setError("");
        try {
            const [dash, brands, posts, traffic] = await Promise.all([
                getFestivalDashboard(),
                getFestivalBrands(),
                getFestivalPosts(),
                getFestivalTraffic().catch(() => null),
                new Promise(r => setTimeout(r, MIN_SKELETON_MS)),
            ]);
            setData({ dash, brands, posts, traffic });
        } catch (e) {
            setError(errorMessage(e));
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);

    // pe brand: campaniile și influencerii (cu platforma de pe care postează), din postările din festival
    const perBrand = useMemo(() => {
        const m = new Map<string, { campaigns: Set<string>; creators: Map<string, Set<string>> }>();
        for (const p of data?.posts ?? []) {
            const e = m.get(p.brandName) ?? { campaigns: new Set<string>(), creators: new Map<string, Set<string>>() };
            e.campaigns.add(p.campaignTitle);
            e.creators.set(p.creatorName, (e.creators.get(p.creatorName) ?? new Set()).add(PLATFORM_LABEL[p.platform]));
            m.set(p.brandName, e);
        }
        return m;
    }, [data]);

    if (!data && !error) return <FullDashboardSkeleton />;

    const d = data?.dash;
    const posts = [...(data?.posts ?? [])].sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
    const brands = [...(data?.brands ?? [])].sort((a, b) => b.fee - a.fee);
    const points = (data?.traffic?.total ?? []).map(p => ({ label: hhmm(p.at), estimate: p.estimate }));
    const hasTraffic = points.some(p => p.estimate > 0);

    return (
        <SponsorShell hideHeader title={tr("Dashboard", "Dashboard")} subtitle={d?.festival.name ?? ""} roleLabel={tr("Festival", "Festival")}>
            {error && (
                <Card className="flex items-center justify-between gap-4">
                    <p role="alert" className="text-sm text-red-300">
                        {error}
                    </p>
                    <button type="button" onClick={() => void load()} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-midnight">
                        {t.dash.retry}
                    </button>
                </Card>
            )}

            {d && (
                <div className="flex flex-1 flex-col gap-5">
                    {/* cifrele festivalului */}
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Card dark className="flex flex-col justify-between gap-6">
                            <CardLabel dark>{tr("Branduri", "Brands")}</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{formatNumber(d.sponsors)}</p>
                                <p className="mt-1 text-xs text-midnight/70">{tr(`${d.stands} standuri în festival`, `${d.stands} booths at the festival`)}</p>
                            </div>
                        </Card>

                        <Card className="flex flex-col justify-between gap-6">
                            <CardLabel>{tr("Influenceri", "Influencers")}</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{formatNumber(d.influencers)}</p>
                                <p className="mt-1 text-xs text-paper/50">{tr(`${d.posts} postări din campaniile festivalului`, `${d.posts} posts from the festival's campaigns`)}</p>
                            </div>
                        </Card>

                        <Card className="flex flex-col justify-between gap-6">
                            <CardLabel>{tr("Trafic în ultimele 24 h", "Traffic in the last 24 h")}</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{formatNumber(d.traffic.last24h)}</p>
                                <p className="mt-1 text-xs text-paper/50">{tr(`${d.traffic.standsOnline} standuri online · estimare`, `${d.traffic.standsOnline} booths online · estimate`)}</p>
                            </div>
                        </Card>

                        <Card className="flex flex-col justify-between gap-6">
                            <CardLabel>{tr("Profit", "Profit")}</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{formatMoney(d.profit.profit)}</p>
                                <p className="mt-1 truncate text-xs text-paper/50">
                                    {tr("Taxe", "Fees")} {formatMoney(d.profit.standFees)} − {tr("costuri", "costs")} {formatMoney(d.profit.costs)}
                                </p>
                            </div>
                        </Card>
                    </div>

                    {/* graficul de trafic + influencerii */}
                    <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
                        <Card className="flex min-h-[330px] flex-col gap-4 xl:min-h-[454px]">
                            <div>
                                <CardLabel>{tr("Traficul de la standuri", "Booth traffic")}</CardLabel>
                                <p className="mt-1 text-xs text-paper/50">{tr("Ultimele 6 ore, estimare din semnale WiFi/BLE (nu un număr exact de persoane)", "The last 6 hours, an estimate from WiFi/BLE signals (not an exact head count)")}</p>
                            </div>
                            {!hasTraffic ? (
                                <div className="grid min-h-44 flex-1 place-items-center rounded-2xl border border-dashed border-paper/15 px-6 text-center text-sm text-paper/50">
                                    {tr("Niciun trafic în ultimele 6 ore. Apare când senzorii (sau simulatorul) trimit date.", "No traffic in the last 6 hours. It appears when the sensors (or the simulator) send data.")}
                                </div>
                            ) : (
                                <div className="min-h-44 flex-1 [contain:size]">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={points} margin={{ top: 10, right: 16, bottom: 0, left: -10 }}>
                                            <defs>
                                                <linearGradient id="trafficFill" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.35} />
                                                    <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid vertical={false} stroke="rgba(245,245,240,0.1)" />
                                            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={32} tick={{ fontSize: 12, fill: "rgba(245,245,240,0.5)" }} />
                                            <YAxis tickLine={false} axisLine={false} width={44} tick={{ fontSize: 12, fill: "rgba(245,245,240,0.5)" }} />
                                            <Tooltip
                                                cursor={{ stroke: "rgba(245,245,240,0.25)" }}
                                                content={({ active, payload }) =>
                                                    active && payload?.length ? (
                                                        <div className="rounded-xl bg-paper px-3 py-2 text-xs text-midnight shadow-lg">
                                                            <p className="font-semibold">{formatNumber(payload[0].payload.estimate)} {tr("persoane (estimare)", "people (estimate)")}</p>
                                                            <p className="text-midnight/60">{payload[0].payload.label}</p>
                                                        </div>
                                                    ) : null
                                                }
                                            />
                                            <Area type="monotone" dataKey="estimate" stroke="var(--color-accent)" strokeWidth={2.5} fill="url(#trafficFill)" dot={false} />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            )}
                        </Card>

                        {/* influencerii care au postat, după vizualizări */}
                        <Card className="flex min-h-[454px] flex-col gap-3">
                            <div>
                                <CardLabel>{tr("Influenceri în festival", "Influencers at the festival")}</CardLabel>
                                <p className="mt-1 text-xs text-paper/50">{tr("După vizualizări, cu platforma de pe care postează", "By views, with the platform they post on")}</p>
                            </div>
                            {posts.length === 0 ? (
                                <p className="text-sm text-paper/50">{tr("Încă nu a postat niciun influencer.", "No influencer has posted yet.")}</p>
                            ) : (
                                <ul data-lenis-prevent className="flex min-h-0 flex-1 flex-col divide-y divide-paper/10 overflow-y-auto [contain:size] [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: "none" }}>
                                    {posts.map(p => (
                                        <li key={p.submissionId} className="flex items-center justify-between gap-3 py-2.5">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold">
                                                    {p.creatorName}
                                                    {p.creatorRating != null && <span className="ml-2 text-xs font-normal text-paper/40">{p.creatorRating.toFixed(1)}/10</span>}
                                                </p>
                                                <p className="truncate text-xs text-paper/50">
                                                    <a href={p.url} target="_blank" rel="noreferrer" className="underline decoration-paper/30 underline-offset-2 hover:text-paper">
                                                        {PLATFORM_LABEL[p.platform]}
                                                    </a>{" "}
                                                    · {p.brandName}
                                                </p>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                <p className="text-sm font-semibold tabular-nums">{p.views != null ? formatNumber(p.views) : "–"}</p>
                                                {p.trafficEffect?.change != null && (
                                                    <p className={`text-xs tabular-nums ${p.trafficEffect.change >= 0 ? "text-accent" : "text-red-300"}`}>
                                                        {p.trafficEffect.change >= 0 ? "+" : ""}
                                                        {Math.round(p.trafficEffect.change * 100)}% {tr("trafic", "traffic")}
                                                    </p>
                                                )}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                    </div>

                    {/* brandurile: stand, campanii, influenceri și de unde postează, trafic, taxă */}
                    <Card className="flex min-h-[362px] flex-1 flex-col gap-4">
                        <div className="flex items-center justify-between gap-4">
                            <div>
                                <h2 className="text-base font-semibold">{tr("Brandurile din festival", "Brands at the festival")}</h2>
                                <p className="text-xs text-paper/50">{tr(`${brands.length} în total`, `${brands.length} in total`)}</p>
                            </div>
                        </div>
                        {brands.length === 0 ? (
                            <p className="rounded-2xl border border-dashed border-paper/15 p-6 text-center text-sm text-paper/50">{tr("Încă nu ai niciun brand în festival.", "You have no brand at the festival yet.")}</p>
                        ) : (
                            <div data-lenis-prevent className="-mx-2 min-h-0 flex-1 overflow-auto px-2 [contain:size] [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: "none" }}>
                                <table className="w-full min-w-[52rem] text-left text-sm">
                                    <thead className="sticky top-0 z-10 bg-page">
                                        <tr className="text-xs text-paper/50">
                                            <th className="py-2 pr-4 font-medium">{tr("Brand", "Brand")}</th>
                                            <th className="py-2 pr-4 font-medium">{tr("Campanii", "Campaigns")}</th>
                                            <th className="py-2 pr-4 font-medium">{tr("Influenceri (de unde postează)", "Influencers (where they post)")}</th>
                                            <th className="py-2 pr-4 text-right font-medium">{tr("Postări", "Posts")}</th>
                                            <th className="py-2 pr-4 text-right font-medium">{tr("Trafic 24 h", "Traffic 24 h")}</th>
                                            <th className="py-2 text-right font-medium">{tr("Taxă stand", "Booth fee")}</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-paper/10">
                                        {brands.map(b => {
                                            const info = perBrand.get(b.brandName);
                                            const creators = info ? [...info.creators.entries()] : [];
                                            return (
                                                <tr key={b.standId} className="align-top">
                                                    <td className="py-3 pr-4">
                                                        <p className="font-semibold">{b.brandName}</p>
                                                        <p className="text-xs text-paper/50">{tr("Stand", "Booth")}: {b.standName}</p>
                                                    </td>
                                                    <td className="py-3 pr-4">
                                                        <p className="font-semibold tabular-nums">{b.campaigns}</p>
                                                        {info && <p className="max-w-56 truncate text-xs text-paper/50" title={[...info.campaigns].join(", ")}>{[...info.campaigns].join(", ")}</p>}
                                                    </td>
                                                    <td className="py-3 pr-4">
                                                        {creators.length === 0 ? (
                                                            <span className="text-paper/40">–</span>
                                                        ) : (
                                                            <ul className="flex flex-wrap gap-1.5">
                                                                {creators.map(([name, platforms]) => (
                                                                    <li key={name} className="rounded-full bg-paper/5 px-2.5 py-1 text-xs">
                                                                        {name} <span className="text-paper/50">· {[...platforms].join(", ")}</span>
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        )}
                                                    </td>
                                                    <td className="py-3 pr-4 text-right tabular-nums">{b.posts}</td>
                                                    <td className="py-3 pr-4 text-right tabular-nums">{formatNumber(b.traffic24h)}</td>
                                                    <td className="whitespace-nowrap py-3 text-right tabular-nums">{formatMoney(b.fee)}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>
                </div>
            )}
        </SponsorShell>
    );
}
