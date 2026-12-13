import { useCallback, useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import Card, { CardLabel } from "@/shared/components/Card";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import SponsorShell from "@/shared/layout/SponsorShell";
import { useAuth } from "@/features/auth/AuthContext";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { errorMessage } from "@/shared/lib/api";
import { formatNumber } from "@/shared/lib/format";
import { getLiveFestivals, getLiveOverview, getLiveTraffic } from "@/features/live/live";
import type { LiveFestival, LiveOverview, LiveTraffic } from "@/features/live/live";
import { ESTIMATE_NOTE, Heatmap, Metric, PostList, StatusChip, TrafficChart, hhmm } from "@/features/live/components/LiveParts";

const REFRESH_MS = 15_000;

// Live-ul unui festival: același ecran pentru organizator, branduri, ambasadori și adminii BrandScope.
// Harta de căldură a standurilor, traficul acum, graficul cu postările ambasadorilor și efectul fiecărei postări.
export default function LivePage() {
    useI18n();
    const { id } = useParams();
    const { user } = useAuth();
    const [festivals, setFestivals] = useState<LiveFestival[] | null>(null);
    const [overview, setOverview] = useState<LiveOverview | null>(null);
    const [traffic, setTraffic] = useState<LiveTraffic | null>(null);
    const [error, setError] = useState("");
    const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

    useEffect(() => {
        getLiveFestivals().then(setFestivals).catch(e => setError(errorMessage(e)));
    }, []);

    const load = useCallback(async (festivalId: string) => {
        try {
            const [o, t] = await Promise.all([getLiveOverview(festivalId), getLiveTraffic(festivalId).catch(() => null)]);
            setOverview(o);
            setTraffic(t);
            setUpdatedAt(new Date());
            setError("");
        } catch (e) {
            setError(errorMessage(e));
        }
    }, []);

    useEffect(() => {
        if (!id) return;
        setOverview(null);
        void load(id);
        const timer = window.setInterval(() => void load(id), REFRESH_MS);
        return () => window.clearInterval(timer);
    }, [id, load]);

    const role = user!.organization.type === "FESTIVAL" ? tr("Festival", "Festival")
        : user!.organization.type === "BRAND" ? tr("Brand", "Brand")
            : user!.organization.type === "ADMIN" ? "Admin" : "Influencer";

    // fără festival ales: primul (cele în desfășurare sunt primele)
    if (!id && festivals?.length) return <Navigate to={`/cont/live/${festivals[0]!.id}`} replace />;
    if (!festivals && !error) return <FullDashboardSkeleton />;

    return (
        <SponsorShell title="Live" subtitle={overview?.festival.name ?? tr("Festivalurile tale", "Your festivals")} roleLabel={role}>
            {festivals && festivals.length > 1 && (
                <div className="flex flex-wrap gap-2">
                    {festivals.map(f => (
                        <Link
                            key={f.id}
                            to={`/cont/live/${f.id}`}
                            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${f.id === id ? "bg-paper text-midnight" : "border border-paper/20 text-paper/70 hover:border-accent"}`}
                        >
                            {f.status === "LIVE" && <span className="size-2 rounded-full bg-red-400" />}
                            {f.name}
                        </Link>
                    ))}
                </div>
            )}

            {error && (
                <Card>
                    <p role="alert" className="text-sm text-red-300">{error}</p>
                </Card>
            )}

            {festivals?.length === 0 && (
                <Card className="flex flex-col gap-2">
                    <p className="text-base font-semibold">{tr("Nu participi încă la niciun festival.", "You are not part of any festival yet.")}</p>
                    <p className="text-sm text-paper/60">
                        {user!.organization.type === "BRAND"
                            ? tr("Live-ul apare când festivalul îți dă un stand sau când legi o campanie de un festival.", "The live view appears when a festival gives you a booth or when you link a campaign to a festival.")
                            : tr("Live-ul apare când accepți o campanie legată de un festival.", "The live view appears when you accept a campaign linked to a festival.")}
                    </p>
                </Card>
            )}

            {id && !overview && !error && <div className="h-96 animate-pulse rounded-3xl border border-paper/10 bg-paper/[0.04]" />}

            {overview && (
                <div className="fade-in flex flex-col gap-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <StatusChip status={overview.festival.status} />
                            <h2 className="font-heading text-2xl font-extrabold tracking-tight">{overview.festival.name}</h2>
                        </div>
                        {updatedAt && <p className="text-xs text-paper/50">{tr("Actualizat la", "Updated at")} {hhmm(updatedAt.toISOString())} · {tr("se reîmprospătează singur", "refreshes automatically")}</p>}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric dark label={tr("Oameni la standuri acum", "People at the booths now")} value={formatNumber(overview.now.last15min)} hint={tr(`ultimele ${overview.heatmap.windowMinutes} minute`, `last ${overview.heatmap.windowMinutes} minutes`)} />
                        <Metric label={tr("În ultima oră", "In the last hour")} value={formatNumber(overview.now.lastHour)} />
                        <Metric label={tr("În ultimele 24 h", "In the last 24 h")} value={formatNumber(overview.last24h.total)} hint={overview.last24h.peak ? tr(`vârf la ${hhmm(overview.last24h.peak.hour)}: ${formatNumber(overview.last24h.peak.estimate)}`, `peak at ${hhmm(overview.last24h.peak.hour)}: ${formatNumber(overview.last24h.peak.estimate)}`) : undefined} />
                        <Metric label={tr("Senzori online", "Sensors online")} value={`${overview.now.standsOnline}/${overview.now.standsTotal}`} hint={tr("standuri care au trimis date în ultimele 5 minute", "booths that sent data in the last 5 minutes")} />
                    </div>

                    <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
                        <Card className="flex flex-col gap-3">
                            <div>
                                <CardLabel>{tr("Harta festivalului", "Festival map")}</CardLabel>
                                <p className="mt-1 text-xs text-paper/50">
                                    {tr("Cercurile mai mari și mai aprinse = standuri mai aglomerate.", "Bigger, brighter circles = busier booths.")}
                                    {overview.heatmap.stands.some(s => s.mine) && ` ${tr("Standul tău e marcat cu alb.", "Your booth has a white ring.")}`}
                                </p>
                            </div>
                            <Heatmap stands={overview.heatmap.stands} windowMinutes={overview.heatmap.windowMinutes} />
                        </Card>
                        <Card className="flex flex-col gap-3">
                            <CardLabel>{tr("Clasamentul standurilor (24 h)", "Booth ranking (24 h)")}</CardLabel>
                            {overview.ranking.length === 0 ? (
                                <p className="text-sm text-paper/50">{tr("Încă nu sunt standuri.", "No booths yet.")}</p>
                            ) : (
                                <ol className="flex flex-col gap-2">
                                    {overview.ranking.map((r, i) => {
                                        const max = overview.ranking[0]!.last24h || 1;
                                        const mine = overview.heatmap.stands.find(s => s.standId === r.standId)?.mine;
                                        return (
                                            <li key={r.standId} className="flex flex-col gap-1">
                                                <div className="flex justify-between gap-2 text-sm">
                                                    <span className={mine ? "font-semibold text-accent" : ""}>
                                                        {i + 1}. {r.name}
                                                        {r.brandName && r.brandName !== r.name && <span className="text-paper/50"> · {r.brandName}</span>}
                                                    </span>
                                                    <span className="tabular-nums text-paper/70">{formatNumber(r.last24h)}</span>
                                                </div>
                                                <div className="h-1.5 overflow-hidden rounded-full bg-paper/10">
                                                    <div className={`h-full rounded-full ${mine ? "bg-paper" : "bg-accent"}`} style={{ width: `${(r.last24h / max) * 100}%` }} />
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ol>
                            )}
                        </Card>
                    </div>

                    <Card className="flex flex-col gap-3">
                        <div>
                            <CardLabel>{tr("Traficul și postările ambasadorilor", "Traffic and ambassador posts")}</CardLabel>
                            <p className="mt-1 text-xs text-paper/50">{tr("Ultimele 6 ore. Linia punctată = momentul în care un ambasador a postat.", "Last 6 hours. Dotted line = when an ambassador posted.")}</p>
                        </div>
                        <TrafficChart traffic={traffic} empty={tr("Niciun trafic în ultimele 6 ore. Apare când senzorii (sau simulatorul) trimit date.", "No traffic in the last 6 hours. It appears when the sensors (or the simulator) send data.")} />
                    </Card>

                    <Card className="flex flex-col gap-2">
                        <CardLabel>{tr("Ce a adus fiecare postare", "What each post brought")}</CardLabel>
                        <p className="text-xs text-paper/50">{tr("Traficul din ora dinainte față de cel din cele 3 ore de după, pe oră.", "Traffic in the hour before vs. the 3 hours after, per hour.")}</p>
                        <PostList posts={overview.posts} empty={tr("Încă nu a postat niciun ambasador.", "No ambassador has posted yet.")} />
                    </Card>

                    <p className="text-xs text-paper/40">{ESTIMATE_NOTE()}</p>
                </div>
            )}
        </SponsorShell>
    );
}
