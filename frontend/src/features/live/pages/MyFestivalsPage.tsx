import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import Card, { CardLabel } from "@/shared/components/Card";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import SponsorShell from "@/shared/layout/SponsorShell";
import { useAuth } from "@/features/auth/AuthContext";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { errorMessage } from "@/shared/lib/api";
import { formatDayLong, formatMoney, formatNumber, formatScore } from "@/shared/lib/format";
import { getAmbassadorFestival, getBrandFestival, getMyFestivals } from "@/features/live/live";
import type { AmbassadorFestival, BrandFestival, LiveFestival } from "@/features/live/live";
import { ESTIMATE_NOTE, Metric, PostList, StatusChip, hhmm, pct } from "@/features/live/components/LiveParts";

// „Festivalurile mele”: ce a însemnat fiecare festival pentru brand (standul, banii, ambasadorii)
// sau pentru influencer (postările lui, ce trafic au adus, locul între ambasadori).
export default function MyFestivalsPage() {
    useI18n();
    const { id } = useParams();
    const { user } = useAuth();
    const role = user!.organization.type === "BRAND" ? "BRAND" : "CREATOR";
    const [festivals, setFestivals] = useState<LiveFestival[] | null>(null);
    const [brand, setBrand] = useState<BrandFestival | null>(null);
    const [ambassador, setAmbassador] = useState<AmbassadorFestival | null>(null);
    const [error, setError] = useState("");

    useEffect(() => {
        getMyFestivals(role).then(setFestivals).catch(e => setError(errorMessage(e)));
    }, [role]);

    useEffect(() => {
        if (!id) return;
        setBrand(null);
        setAmbassador(null);
        (role === "BRAND" ? getBrandFestival(id).then(setBrand) : getAmbassadorFestival(id).then(setAmbassador)).catch(e => setError(errorMessage(e)));
    }, [id, role]);

    if (!id && festivals?.length) return <Navigate to={`/cont/festivaluri/${festivals[0]!.id}`} replace />;
    // până sosesc datele, tot ecranul e schelet (și bara din stânga), ca totul să apară deodată
    if ((!festivals && !error) || (id && !brand && !ambassador && !error)) return <FullDashboardSkeleton variant="campaigns" />;
    const festival = brand?.festival ?? ambassador?.festival;

    return (
        <SponsorShell
            hideHeader
            fit
            title={tr("Festivaluri", "Festivals")}
            subtitle={festival?.name ?? ""}
            roleLabel={role === "BRAND" ? tr("Brand", "Brand") : "Influencer"}
            toolbar={
                // chenarul lung de sus: festivalul (sau tab-uri, dacă sunt mai multe), starea cu datele și „Vezi live”
                <div className="flex min-h-[66px] items-center justify-between gap-4 rounded-3xl border border-paper/15 p-2">
                    <div data-lenis-prevent className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: "none" }}>
                        {festivals && festivals.length > 1 ? (
                            festivals.map(f => (
                                <Link
                                    key={f.id}
                                    to={`/cont/festivaluri/${f.id}`}
                                    className={`flex h-12 min-w-fit items-center gap-2 whitespace-nowrap rounded-2xl border px-5 text-sm font-medium transition-colors ${
                                        f.id === id ? "border-paper/25 bg-paper/10 text-paper" : "border-transparent text-paper/60 hover:bg-paper/5 hover:text-paper"
                                    }`}
                                >
                                    {f.status === "LIVE" && <span className="size-2 rounded-full bg-red-400" />}
                                    {f.name}
                                </Link>
                            ))
                        ) : (
                            <div className="flex items-center gap-3 px-3">
                                {festival && <StatusChip status={festival.status} />}
                                <h1 className="truncate font-heading text-lg font-extrabold tracking-tight">{festival?.name ?? tr("Festivaluri", "Festivals")}</h1>
                            </div>
                        )}
                    </div>
                    <div className="flex shrink-0 items-center gap-3 pr-1">
                        {festival && (
                            <p className="hidden text-xs text-paper/50 sm:block">
                                {festival.startsAt ? formatDayLong(festival.startsAt) : "–"} – {festival.endsAt ? formatDayLong(festival.endsAt) : "–"}
                            </p>
                        )}
                        {id && (
                            <Link to={`/cont/live/${id}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-midnight hover:opacity-90">
                                {tr("Vezi live", "Open live")} →
                            </Link>
                        )}
                    </div>
                </div>
            }
        >
            {error && (
                <Card>
                    <p role="alert" className="text-sm text-red-300">{error}</p>
                </Card>
            )}

            {festivals?.length === 0 && (
                <Card className="flex flex-col gap-2">
                    <p className="text-base font-semibold">{tr("Nu participi încă la niciun festival.", "You are not part of any festival yet.")}</p>
                    <p className="text-sm text-paper/60">
                        {role === "BRAND"
                            ? tr("Un festival apare aici când îți dă un stand sau când legi o campanie de el (câmpul „Festival” din ofertă).", "A festival appears here when it gives you a booth or when you link a campaign to it (the “Festival” field in the offer).")
                            : tr("Un festival apare aici când accepți o campanie legată de el.", "A festival appears here when you accept a campaign linked to it.")}
                    </p>
                </Card>
            )}

            {brand && <BrandView data={brand} />}
            {ambassador && <AmbassadorView data={ambassador} />}
            {(brand || ambassador) && <p className="text-xs text-paper/40">{ESTIMATE_NOTE()}</p>}
        </SponsorShell>
    );
}

function BrandView({ data }: { data: BrandFestival }) {
    const m = data.money;
    return (
        <div className="flex flex-col gap-5">
            {/* banii */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Metric dark label={tr("Ai investit", "You invested")} value={formatMoney(m.spent)} hint={tr(`stand ${formatMoney(m.standFees)} + influenceri ${formatMoney(m.influencerFees)}`, `booth ${formatMoney(m.standFees)} + influencers ${formatMoney(m.influencerFees)}`)} />
                <Metric
                    label={tr("Vânzări în festival", "Sales during the festival")}
                    value={m.revenue === null ? "–" : formatMoney(m.revenue)}
                    hint={m.revenue === null ? tr("încarcă vânzările (PDF) ca să apară", "upload your sales (PDF) to see them") : m.codeUses !== null ? tr(`${formatNumber(m.codeUses)} folosiri de cod · ${formatMoney(m.codeRevenue ?? 0)}`, `${formatNumber(m.codeUses)} code uses · ${formatMoney(m.codeRevenue ?? 0)}`) : undefined}
                />
                <Metric label="ROI" value={m.roi === null ? "–" : pct(m.roi)} hint={tr("(vânzări − investiție) / investiție", "(sales − investment) / investment")} />
                <Metric label={tr("Cost pe vizitator la stand", "Cost per booth visitor")} value={m.costPerVisitor === null ? "–" : formatMoney(m.costPerVisitor)} hint={m.costPerThousandViews !== null ? tr(`${formatMoney(m.costPerThousandViews)} la 1.000 de vizualizări (influenceri)`, `${formatMoney(m.costPerThousandViews)} per 1,000 views (influencers)`) : undefined} />
            </div>

            {/* standurile */}
            {data.stands.length === 0 ? (
                <Card>
                    <p className="text-sm text-paper/60">{tr("Nu ai stand la acest festival; vezi mai jos ce au adus ambasadorii tăi.", "You have no booth at this festival; see below what your ambassadors brought.")}</p>
                </Card>
            ) : (
                data.stands.map(s => (
                    <Card key={s.id} className="flex flex-col gap-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <CardLabel>{tr("Standul tău", "Your booth")}</CardLabel>
                                <p className="font-heading text-2xl font-extrabold">{s.name}</p>
                            </div>
                            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${s.online ? "bg-accent/15 text-accent" : "bg-paper/10 text-paper/60"}`}>
                                {s.online ? tr("senzor online", "sensor online") : tr("senzor offline", "sensor offline")}
                            </span>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            <Metric label={tr("Vizitatori în festival", "Visitors during the festival")} value={formatNumber(s.visitors)} hint={tr(`${formatNumber(s.last24h)} în ultimele 24 h`, `${formatNumber(s.last24h)} in the last 24 h`)} />
                            <Metric label={tr("Locul în clasament", "Ranking")} value={`${s.rank}/${s.of}`} hint={s.shareOfFestival !== null ? tr(`${Math.round(s.shareOfFestival * 100)}% din traficul festivalului`, `${Math.round(s.shareOfFestival * 100)}% of the festival's traffic`) : undefined} />
                            <Metric label={tr("Ora de vârf", "Peak hour")} value={s.peak ? hhmm(s.peak.hour) : "–"} hint={s.peak ? tr(`${formatNumber(s.peak.estimate)} oameni în acea oră`, `${formatNumber(s.peak.estimate)} people in that hour`) : undefined} />
                            <Metric label={tr("Taxa standului", "Booth fee")} value={formatMoney(s.fee)} hint={s.costPerVisitor !== null ? tr(`${formatMoney(s.costPerVisitor)} pe vizitator`, `${formatMoney(s.costPerVisitor)} per visitor`) : undefined} />
                        </div>
                    </Card>
                ))
            )}

            {/* ambasadorii */}
            <Card className="flex flex-col gap-3">
                <div>
                    <CardLabel>{tr("Ambasadorii tăi la festival", "Your ambassadors at the festival")}</CardLabel>
                    <p className="mt-1 text-xs text-paper/50">{tr(`${data.reach.posts} postări · ${formatNumber(data.reach.views)} vizualizări. Ordonați după traficul adus la stand.`, `${data.reach.posts} posts · ${formatNumber(data.reach.views)} views. Ordered by traffic brought to the booth.`)}</p>
                </div>
                {data.ambassadors.length === 0 ? (
                    <p className="text-sm text-paper/50">{tr("Nicio campanie cu influenceri legată de acest festival.", "No influencer campaign linked to this festival.")}</p>
                ) : (
                    <div className="-mx-2 overflow-x-auto px-2">
                        <table className="w-full min-w-[36rem] text-left text-sm">
                            <thead>
                                <tr className="text-xs text-paper/50">
                                    <th className="py-2 pr-4 font-medium">{tr("Ambasador", "Ambassador")}</th>
                                    <th className="py-2 pr-4 text-right font-medium">{tr("Postări", "Posts")}</th>
                                    <th className="py-2 pr-4 text-right font-medium">{tr("Vizualizări", "Views")}</th>
                                    <th className="py-2 pr-4 text-right font-medium">{tr("Trafic adus la stand", "Booth traffic lift")}</th>
                                    <th className="py-2 text-right font-medium">{tr("Onorariu", "Fee")}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-paper/10">
                                {data.ambassadors.map(a => (
                                    <tr key={a.creatorId}>
                                        <td className="py-2.5 pr-4">
                                            <span className="font-semibold">{a.name}</span>
                                            {a.rating !== null && <span className="ml-2 text-xs text-paper/50">{formatScore(a.rating)}/10</span>}
                                        </td>
                                        <td className="py-2.5 pr-4 text-right tabular-nums">{a.posts}</td>
                                        <td className="py-2.5 pr-4 text-right tabular-nums">{formatNumber(a.views)}</td>
                                        <td className={`py-2.5 pr-4 text-right font-semibold tabular-nums ${a.averageStandChange === null ? "text-paper/40" : a.averageStandChange >= 0 ? "text-accent" : "text-red-300"}`}>
                                            {a.averageStandChange === null ? "–" : pct(a.averageStandChange)}
                                        </td>
                                        <td className="whitespace-nowrap py-2.5 text-right tabular-nums">{formatMoney(a.fee)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            <Card className="flex flex-col gap-2">
                <CardLabel>{tr("Postările de la festival", "Posts from the festival")}</CardLabel>
                <PostList posts={data.posts} empty={tr("Încă nu a postat niciun ambasador.", "No ambassador has posted yet.")} />
            </Card>
        </div>
    );
}

function AmbassadorView({ data }: { data: AmbassadorFestival }) {
    return (
        <div className="flex flex-col gap-5">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Metric dark label={tr("Câștigul tău din festival", "Your festival earnings")} value={formatMoney(data.earnings)} hint={tr(`${data.campaigns.length} campanii`, `${data.campaigns.length} campaigns`)} />
                <Metric label={tr("Locul tău între ambasadori", "Your place among ambassadors")} value={data.ranking.position ? `${data.ranking.position}/${data.ranking.of}` : "–"} hint={tr("după traficul adus la standuri", "by traffic brought to booths")} />
                <Metric label={tr("Trafic adus, în medie", "Average traffic lift")} value={data.totals.averageStandChange === null ? "–" : pct(data.totals.averageStandChange)} hint={tr("la standul brandului, după postările tale", "at the brand's booth, after your posts")} />
                <Metric label={tr("Postări și vizualizări", "Posts and views")} value={formatNumber(data.totals.views)} hint={tr(`${data.totals.posts} postări`, `${data.totals.posts} posts`)} />
            </div>

            {data.best && (
                <Card dark className="flex flex-col gap-1">
                    <p className="text-sm font-medium text-midnight/70">{tr("Cea mai bună postare a ta", "Your best post")}</p>
                    <p className="font-heading text-2xl font-extrabold">
                        {data.best.impact?.change != null ? pct(data.best.impact.change) : "–"} {tr(`la standul ${data.best.brandName ?? ""}`, `at ${data.best.brandName ?? ""}'s booth`)}
                    </p>
                    <p className="text-sm text-midnight/70">{hhmm(data.best.postedAt)} · {tr("traficul înainte și după", "traffic before and after")}: {data.best.impact ? `${Math.round(data.best.impact.beforePerHour)} → ${Math.round(data.best.impact.afterPerHour)} ${tr("oameni/oră", "people/h")}` : "–"}</p>
                </Card>
            )}

            <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
                <Card className="flex flex-col gap-2">
                    <CardLabel>{tr("Postările tale de la festival", "Your festival posts")}</CardLabel>
                    <PostList posts={data.posts} empty={tr("Încă n-ai postat nimic dintr-o campanie a festivalului.", "You have not posted from a festival campaign yet.")} />
                </Card>
                <Card className="flex flex-col gap-3">
                    <CardLabel>{tr("Clasamentul ambasadorilor", "Ambassador leaderboard")}</CardLabel>
                    {data.leaderboard.length === 0 ? (
                        <p className="text-sm text-paper/50">{tr("Încă nu a postat niciun ambasador.", "No ambassador has posted yet.")}</p>
                    ) : (
                        <ol className="flex flex-col divide-y divide-paper/10">
                            {data.leaderboard.map((r, i) => (
                                <li key={r.creatorId} className={`flex items-center justify-between gap-2 py-2 text-sm ${r.creatorId === data.leaderboard[(data.ranking.position ?? 0) - 1]?.creatorId ? "font-semibold text-accent" : ""}`}>
                                    <span>
                                        {i + 1}. {r.name} <span className="text-xs font-normal text-paper/50">· {r.posts} {tr("postări", "posts")}</span>
                                    </span>
                                    <span className="tabular-nums">{r.averageStandChange === null ? "–" : pct(r.averageStandChange)}</span>
                                </li>
                            ))}
                        </ol>
                    )}
                </Card>
            </div>

            <Card className="flex flex-col gap-2">
                <CardLabel>{tr("Campaniile tale la festival", "Your festival campaigns")}</CardLabel>
                <ul className="flex flex-col divide-y divide-paper/10">
                    {data.campaigns.map(c => (
                        <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                            <Link to={`/cont/campanii/${c.id}`} className="font-semibold hover:text-accent">{c.title}</Link>
                            <span className="text-paper/60">
                                {formatMoney(c.fee)} · {c.completed ? tr("livrat", "delivered") : tr(`termen ${formatDayLong(c.deadline)}`, `due ${formatDayLong(c.deadline)}`)}
                            </span>
                        </li>
                    ))}
                </ul>
            </Card>
        </div>
    );
}
