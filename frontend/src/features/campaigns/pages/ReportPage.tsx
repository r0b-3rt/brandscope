import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Card, { CardLabel } from "@/shared/components/Card";
import PageBar from "@/shared/components/PageBar";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import SponsorShell from "@/shared/layout/SponsorShell";
import { errorMessage } from "@/shared/lib/api";
import { useAuth } from "@/features/auth/AuthContext";
import { formatDayLong, formatMoney, formatNumber, formatScore } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import { clock, getReport, reportTitle } from "@/features/campaigns/workspace";
import type { FullReport, Role, ScoreKey } from "@/features/campaigns/workspace";

// Raportul complet al unei postări: nota și din ce e făcută, cifrele, cum au crescut vizualizările,
// comparația cu reclamele, checklist-ul AI, click-uri și vânzări, plus concluzia scrisă. Același pentru brand și influencer.

const component = (): Record<ScoreKey, string> => ({
    brief: tr("Brief respectat", "Brief followed"),
    views: tr("Vizualizări față de țintă", "Views versus target"),
    engagement: tr("Engagement", "Engagement"),
    cost: tr("Cost față de reclame", "Cost versus ads"),
    sentiment: tr("Comentarii pozitive", "Positive comments"),
});
const source = (): Record<string, string> => ({ MOCK: tr("simulare", "simulation"), MANUAL: tr("introduse manual", "entered manually"), REAL: tr("de la platformă", "from the platform") });
const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits).replace(".", tr(",", "."))}%`;
const HOUR = 3_600_000;

function Metric({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
    return (
        <div className="rounded-2xl bg-paper/5 px-4 py-3">
            <p className="text-xs text-paper/50">{label}</p>
            <p className="mt-1 font-heading text-2xl font-extrabold leading-none">{value}</p>
            {hint && <p className="mt-1.5 text-xs text-paper/50">{hint}</p>}
        </div>
    );
}

function ViewsChart({ data }: { data: NonNullable<FullReport["data"]> }) {
    useI18n();
    const posted = new Date(data.postedAt).getTime();
    const points = data.history.map(h => ({ hour: Math.round(((new Date(h.capturedAt).getTime() - posted) / HOUR) * 10) / 10, views: h.views }));
    if (points.length < 2) return <p className="text-sm text-paper/50">{tr("Prea puține măsurători pentru grafic.", "Too few measurements for the chart.")}</p>;
    const max = Math.max(data.expectedViews, ...points.map(p => p.views));
    return (
        <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={points} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
                    <defs>
                        <linearGradient id="viewsFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="rgba(245,245,240,0.1)" />
                    <XAxis
                        dataKey="hour"
                        type="number"
                        domain={[0, "dataMax"]}
                        tickFormatter={h => (h >= 48 ? `${Math.round(h / 24)}${tr("z", "d")}` : `${h}h`)}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 12, fill: "rgba(245,245,240,0.5)" }}
                    />
                    <YAxis
                        domain={[0, Math.ceil(max * 1.08)]}
                        tickFormatter={v => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                        tickLine={false}
                        axisLine={false}
                        width={44}
                        tick={{ fontSize: 12, fill: "rgba(245,245,240,0.5)" }}
                    />
                    <ReferenceLine y={data.expectedViews} stroke="rgba(245,245,240,0.4)" strokeDasharray="4 4" label={{ value: tr("ținta", "target"), position: "insideTopLeft", fill: "rgba(245,245,240,0.6)", fontSize: 12 }} />
                    <Tooltip
                        cursor={{ stroke: "rgba(245,245,240,0.25)" }}
                        content={({ active, payload }) =>
                            active && payload?.length ? (
                                <div className="rounded-xl bg-paper px-3 py-2 text-xs text-midnight shadow-lg">
                                    <p className="font-semibold">{formatNumber(payload[0].payload.views)} {tr("vizualizări", "views")}</p>
                                    <p className="text-midnight/60">{tr(`la ${payload[0].payload.hour} ore după postare`, `${payload[0].payload.hour} hours after posting`)}</p>
                                </div>
                            ) : null
                        }
                    />
                    <Area type="monotone" dataKey="views" stroke="var(--color-accent)" strokeWidth={2.5} fill="url(#viewsFill)" dot={false} />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}

export default function ReportPage() {
    useI18n();
    const COMPONENT = component();
    const SOURCE = source();
    const { id = "" } = useParams();
    const { user } = useAuth();
    const role: Role = user!.organization.type === "BRAND" ? "BRAND" : "CREATOR";
    const [report, setReport] = useState<FullReport | null>(null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        try {
            setReport(await getReport(role, id));
            setError("");
        } catch (e) {
            setError(errorMessage(e));
        }
    }, [id, role]);
    useEffect(() => {
        void load();
    }, [load]);
    // cât se generează, mai întrebăm
    useEffect(() => {
        if (!report || !["PENDING", "GENERATING"].includes(report.status)) return;
        const t = window.setTimeout(() => void load(), 3000);
        return () => window.clearTimeout(t);
    }, [report, load]);

    const d = report?.data;
    const back = report ? `/cont/campanii/${report.campaignId}` : "/cont/campanii";

    // până sosesc datele, tot ecranul e schelet (și bara din stânga), ca totul să apară deodată
    if (!report && !error) return <FullDashboardSkeleton variant="campaigns" />;

    return (
        <SponsorShell
            hideHeader
            fit
            title={d ? d.campaign.title : tr("Raport", "Report")}
            subtitle=""
            roleLabel={role === "BRAND" ? tr("Brand", "Brand") : tr("Influencer", "Influencer")}
            toolbar={
                <PageBar
                    back={back}
                    backLabel={tr("Înapoi la campanie", "Back to the campaign")}
                    title={d ? d.campaign.title : tr("Raport", "Report")}
                    subtitle={d ? `${report ? reportTitle(report) : ""} · ${d.creator.name} · ${PLATFORM_LABEL[d.platform]}` : tr("Se încarcă…", "Loading…")}
                    actions={
                        report?.pdfUrl && report.status === "READY" ? (
                            <a href={report.pdfUrl} className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-midnight hover:opacity-90">
                                {tr("Descarcă PDF", "Download PDF")}
                            </a>
                        ) : null
                    }
                />
            }
        >
            {error && (
                <Card>
                    <p role="alert" className="text-sm text-red-300">
                        {error}
                    </p>
                </Card>
            )}
            {report && !d && (
                <Card>
                    <p className="text-sm text-paper/70">
                        {report.status === "FAILED" ? (report.error ?? tr("Raportul nu a putut fi generat.", "The report could not be generated.")) : tr("Raportul se generează… durează câteva secunde.", "The report is being generated… it takes a few seconds.")}
                    </p>
                </Card>
            )}

            {report && d && (
                <div className="fade-in flex flex-col gap-5">
                    {d.simulation && (
                        <Card className="flex flex-col gap-1 border-accent/40">
                            <p className="text-sm font-semibold">
                                <span className="mr-2 rounded-full bg-accent px-2.5 py-0.5 text-xs text-midnight">{tr("Simulare", "Simulation")}</span>
                                {tr("Scenariu", "Scenario")}: {d.simulation.scenario.label}
                            </p>
                            <p className="text-sm text-paper/60">
                                {d.simulation.scenario.description} {tr(`Cifrele sunt generate (contul nu e conectat la ${PLATFORM_LABEL[d.platform]})`, `The figures are generated (the account is not connected to ${PLATFORM_LABEL[d.platform]})`)}
                                {d.simulation.horizonHours ? tr(`, ca și cum ar fi trecut ${d.simulation.horizonHours === 168 ? "7 zile" : `${d.simulation.horizonHours} de ore`} de la postare.`, `, as if ${d.simulation.horizonHours === 168 ? "7 days" : `${d.simulation.horizonHours} hours`} had passed since posting.`) : "."}
                            </p>
                        </Card>
                    )}

                    {/* nota și din ce e făcută */}
                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                        <Card dark className="flex flex-col justify-between gap-6">
                            <div>
                                <CardLabel dark>{tr("Nota postării", "Post score")}</CardLabel>
                                <p className="mt-2 font-heading text-7xl font-extrabold leading-none tracking-tighter">
                                    {formatScore(d.score.score)}
                                    <span className="text-2xl text-midnight/50">/10</span>
                                </p>
                            </div>
                            <p className="text-sm text-midnight/70">
                                {tr("Cifre până la", "Figures up to")} {formatDayLong(d.asOf)} · {d.source ? SOURCE[d.source] ?? d.source : tr("fără cifre", "no figures")}
                            </p>
                        </Card>
                        <Card className="flex flex-col gap-3">
                            <CardLabel>{tr("Din ce e făcută nota", "What the score is made of")}</CardLabel>
                            <ul className="flex flex-col gap-3">
                                {(Object.keys(COMPONENT) as ScoreKey[]).map(k => {
                                    const c = d.score.components[k];
                                    return (
                                        <li key={k} className="flex flex-col gap-1">
                                            <div className="flex justify-between text-sm">
                                                <span>{COMPONENT[k]}</span>
                                                <span className="text-paper/60">
                                                    {c.value === null ? tr("indisponibil", "unavailable") : `${formatScore(c.value * 10)}/10`} · {Math.round(c.weight * 100)}%
                                                </span>
                                            </div>
                                            <div className="h-2 overflow-hidden rounded-full bg-paper/10">
                                                <div className="h-full rounded-full bg-accent" style={{ width: `${(c.value ?? 0) * 100}%` }} />
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </Card>
                    </div>

                    {/* cifrele */}
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric
                            label={tr("Vizualizări", "Views")}
                            value={d.metrics.views === null ? "–" : formatNumber(d.metrics.views)}
                            hint={d.viewsProgress !== null ? tr(`${pct(d.viewsProgress, 0)} din ținta de ${formatNumber(d.expectedViews)}`, `${pct(d.viewsProgress, 0)} of the ${formatNumber(d.expectedViews)} target`) : undefined}
                        />
                        <Metric label={tr("Engagement", "Engagement")} value={d.engagementRate === null ? "–" : pct(d.engagementRate)} hint={tr("aprecieri, comentarii, distribuiri și salvări / vizualizări", "likes, comments, shares and saves / views")} />
                        <Metric
                            label={tr("Față de reclame plătite", "Versus paid ads")}
                            value={d.ads.label ?? "–"}
                            hint={d.ads.adViews !== null ? tr(`aceiași bani în reclame: ~${formatNumber(Math.round(d.ads.adViews))} afișări (CPM ${formatMoney(d.cpm)})`, `the same money in ads: ~${formatNumber(Math.round(d.ads.adViews))} impressions (CPM ${formatMoney(d.cpm)})`) : undefined}
                        />
                        <Metric label={tr("Comentarii pozitive", "Positive comments")} value={d.sentiment ? pct(d.sentiment.positive, 0) : "–"} />
                        <Metric label={tr("Aprecieri", "Likes")} value={d.metrics.likes === null ? "–" : formatNumber(d.metrics.likes)} />
                        <Metric label={tr("Comentarii", "Comments")} value={d.metrics.comments === null ? "–" : formatNumber(d.metrics.comments)} />
                        <Metric label={tr("Distribuiri", "Shares")} value={d.metrics.shares === null ? "–" : formatNumber(d.metrics.shares)} />
                        <Metric label={tr("Salvări", "Saves")} value={d.metrics.saves === null ? "–" : formatNumber(d.metrics.saves)} hint={d.metrics.saves === null ? tr(`${PLATFORM_LABEL[d.platform]} nu le face publice`, `${PLATFORM_LABEL[d.platform]} does not make them public`) : undefined} />
                    </div>

                    <Card className="flex flex-col gap-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <CardLabel>{tr("Cum au crescut vizualizările", "How the views grew")}</CardLabel>
                            <p className="text-xs text-paper/50">
                                {tr("postat pe", "posted on")} {formatDayLong(d.postedAt)}
                                {d.postUrl && (
                                    <>
                                        {" · "}
                                        <a href={d.postUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-paper">
                                            {tr("deschide postarea", "open the post")}
                                        </a>
                                    </>
                                )}
                            </p>
                        </div>
                        <ViewsChart data={d} />
                    </Card>

                    {/* trafic și vânzări */}
                    {(d.tracking || d.sales || d.trafficEffect) && (
                        <div className="grid gap-3 sm:grid-cols-3">
                            {d.tracking && <Metric label={tr("Click-uri pe linkul scurt", "Short link clicks")} value={formatNumber(d.tracking.clicks)} hint={`/r/${d.tracking.code}`} />}
                            {d.sales && (
                                <Metric
                                    label={`${tr("Folosiri ale codului", "Code uses")}${d.tracking?.discountCode ? ` ${d.tracking.discountCode}` : ""}`}
                                    value={formatNumber(d.sales.codeUses)}
                                    hint={`${formatMoney(d.sales.codeRevenue)} ${tr("vânzări", "in sales")} · ${SOURCE[d.sales.source] ?? d.sales.source}`}
                                />
                            )}
                            {d.trafficEffect && (
                                <Metric
                                    label={tr("Trafic la stand după postare", "Booth traffic after posting")}
                                    value={d.trafficEffect.change === null ? "–" : `${d.trafficEffect.change >= 0 ? "+" : ""}${pct(d.trafficEffect.change, 0)}`}
                                    hint={`${Math.round(d.trafficEffect.beforePerHour)} → ${Math.round(d.trafficEffect.afterPerHour)} ${tr("persoane / oră", "people / hour")}`}
                                />
                            )}
                        </div>
                    )}

                    {/* concluzia */}
                    <Card className="flex flex-col gap-4">
                        <div className="flex items-center justify-between gap-2">
                            <CardLabel>{tr("Concluzie", "Conclusion")}</CardLabel>
                            <span className="text-xs text-paper/40">{d.narrative.source === "ai" ? tr("✦ scrisă de AI din cifrele de mai sus", "✦ written by AI from the figures above") : tr("generată automat", "generated automatically")}</span>
                        </div>
                        <p className="text-base leading-relaxed">{d.narrative.summary}</p>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {d.narrative.strengths.length > 0 && (
                                <div>
                                    <p className="mb-2 text-sm font-semibold text-accent">{tr("Ce a mers", "What worked")}</p>
                                    <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-paper/80">
                                        {d.narrative.strengths.map(s => (
                                            <li key={s}>{s}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            {d.narrative.improvements.length > 0 && (
                                <div>
                                    <p className="mb-2 text-sm font-semibold">{tr("Ce se poate îmbunătăți", "What can be improved")}</p>
                                    <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-paper/80">
                                        {d.narrative.improvements.map(s => (
                                            <li key={s}>{s}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                        <p className="rounded-2xl bg-paper/5 px-4 py-3 text-sm">
                            <strong>{tr("Recomandare", "Recommendation")}:</strong> {d.narrative.recommendation}
                        </p>
                    </Card>

                    {/* clipul și checklist-ul */}
                    {d.brief && (
                        <Card className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                            {d.videoUrl ? (
                                <video src={d.videoUrl} controls preload="metadata" className="max-h-[28rem] w-full rounded-2xl bg-black object-contain" />
                            ) : (
                                <div className="grid min-h-48 place-items-center rounded-2xl bg-paper/5 text-sm text-paper/50">{tr("Clipul nu mai e disponibil.", "The clip is no longer available.")}</div>
                            )}
                            <div className="flex flex-col gap-3">
                                <CardLabel>
                                    {tr("Cerințele din contract", "Requirements in the agreement")} {d.brief.passed !== null && `· ${d.brief.passed} ${tr("din", "of")} ${d.brief.total} ${tr("îndeplinite", "met")}`}
                                </CardLabel>
                                {d.brief.summary && <p className="text-sm text-paper/70">{d.brief.summary}</p>}
                                <ul className="flex flex-col gap-2">
                                    {d.brief.requirements.map(r => (
                                        <li key={r.id} className="flex gap-3 rounded-2xl bg-paper/5 p-3">
                                            {r.frameUrl && <img src={r.frameUrl} alt="" className="h-20 w-14 shrink-0 rounded-lg object-cover" />}
                                            <div className="min-w-0 text-sm">
                                                <p className="font-medium">
                                                    <span className={r.passed ? "text-accent" : r.passed === false ? "text-red-300" : "text-paper/50"}>
                                                        {r.passed ? "✓" : r.passed === false ? "✗" : "?"}
                                                    </span>{" "}
                                                    {r.text}
                                                    {r.second !== null && <span className="text-paper/50"> · {tr("la", "at")} {clock(r.second)}</span>}
                                                </p>
                                                {r.evidence && <p className="mt-0.5 text-paper/60">{r.evidence}</p>}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </Card>
                    )}
                </div>
            )}
        </SponsorShell>
    );
}
