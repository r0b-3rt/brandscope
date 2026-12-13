import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import Card, { CardLabel } from "@/shared/components/Card";
import PageBar from "@/shared/components/PageBar";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import SponsorShell from "@/shared/layout/SponsorShell";
import { errorMessage } from "@/shared/lib/api";
import { useAuth } from "@/features/auth/AuthContext";
import { formatDayLong, formatMoney, formatNumber, formatScore } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import { getCollaboration, getRecommendations } from "@/features/campaigns/workspace";
import type { Collaboration, Recommendation, Role } from "@/features/campaigns/workspace";

// Raportul întregii colaborări cu un influencer: nota colaborării, totalurile tuturor clipurilor, fiecare clip cu nota lui,
// concluzia și (pentru brand) ce alți influenceri merită încercați data viitoare.

const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits).replace(".", tr(",", "."))}%`;
const VERDICT_CLS: Record<Collaboration["verdict"]["level"], string> = {
    AGAIN: "bg-accent text-midnight",
    MAYBE: "bg-paper text-midnight",
    NO: "bg-red-500/20 text-red-200",
    PENDING: "bg-paper/10 text-paper/70",
};
const statusLabel = (): Record<string, string> => ({
    EMPTY: tr("neurcat", "not uploaded"), UPLOADED: tr("se verifică", "being checked"), ANALYZING: tr("se verifică", "being checked"), ANALYZED: tr("verificat", "checked"), ANALYSIS_FAILED: tr("verificare manuală", "manual check"),
    SENT: tr("la brand", "with the brand"), CHANGES_REQUESTED: tr("modificări cerute", "changes requested"), APPROVED: tr("aprobat, nepostat", "approved, not posted"), POSTED: tr("postat", "posted"),
});
const horizon = (h: number) =>
    h >= 160 ? tr("la 7 zile", "at 7 days") : h >= 22 ? tr(`la ${Math.round(h)} de ore`, `at ${Math.round(h)} hours`) : h >= 1 ? tr(`la ${Math.round(h)} ore`, `at ${Math.round(h)} hours`) : tr("imediat după postare", "right after posting");

function Metric({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
    return (
        <div className="rounded-2xl bg-paper/5 px-4 py-3">
            <p className="text-xs text-paper/50">{label}</p>
            <p className="mt-1 font-heading text-2xl font-extrabold leading-none">{value}</p>
            {hint && <p className="mt-1.5 text-xs text-paper/50">{hint}</p>}
        </div>
    );
}

function Recommendations({ campaignId, creatorId }: { campaignId: string; creatorId: string }) {
    useI18n();
    const [items, setItems] = useState<Recommendation[] | null>(null);
    const [error, setError] = useState("");
    useEffect(() => {
        getRecommendations(campaignId, creatorId)
            .then(r => setItems(r.candidates.slice(0, 3)))
            .catch(e => setError(errorMessage(e)));
    }, [campaignId, creatorId]);

    return (
        <Card className="flex flex-col gap-4">
            <div>
                <CardLabel>{tr("Pe cine să încerci data viitoare", "Who to try next time")}</CardLabel>
                <p className="mt-1 text-xs text-paper/50">{tr("Influenceri potriviți pentru brand și pentru platformele campaniei, comparați cu această colaborare.", "Influencers who fit the brand and the campaign platforms, compared with this collaboration.")}</p>
            </div>
            {error && <p className="text-sm text-red-300">{error}</p>}
            {!items && !error && <div className="h-32 animate-pulse rounded-2xl bg-paper/5" />}
            {items && items.length === 0 && <p className="text-sm text-paper/60">{tr("Momentan nu sunt alți influenceri potriviți.", "There are no other suitable influencers right now.")}</p>}
            {items && items.length > 0 && (
                <ul className="grid gap-3 lg:grid-cols-3">
                    {items.map(c => (
                        <li key={c.id} className="flex flex-col gap-2 rounded-2xl border border-paper/15 p-4">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="truncate font-semibold">{c.name}</p>
                                    <p className="text-xs text-paper/50">
                                        {[c.niche, c.accounts[0] && `${formatNumber(c.accounts[0].followers ?? 0)} ${tr("pe", "on")} ${PLATFORM_LABEL[c.accounts[0].platform] ?? c.accounts[0].platform}`].filter(Boolean).join(" · ")}
                                    </p>
                                </div>
                                <span className="shrink-0 rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent">{c.matchScore}% {tr("potrivire", "match")}</span>
                            </div>
                            <p className="text-sm text-paper/80">{c.why}</p>
                            <p className="mt-auto text-xs text-paper/50">{tr("Nota BrandScope", "BrandScope score")}: {c.rating == null ? tr("încă fără notă", "no score yet") : `${formatScore(c.rating)}/10`}</p>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

export default function CollaborationPage() {
    useI18n();
    const { id = "", creatorId: param } = useParams();
    const { user } = useAuth();
    const role: Role = user!.organization.type === "BRAND" ? "BRAND" : "CREATOR";
    const creatorId = param ?? user!.organization.id;
    const [data, setData] = useState<Collaboration | null>(null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        try {
            setData(await getCollaboration(role, id, creatorId));
            setError("");
        } catch (e) {
            setError(errorMessage(e));
        }
    }, [role, id, creatorId]);
    useEffect(() => {
        void load();
    }, [load]);

    const t = data?.totals;

    // până sosesc datele, tot ecranul e schelet (și bara din stânga), ca totul să apară deodată
    if (!data && !error) return <FullDashboardSkeleton variant="campaigns" />;

    return (
        <SponsorShell
            hideHeader
            fit
            title={tr("Raportul colaborării", "Collaboration report")}
            subtitle=""
            roleLabel={role === "BRAND" ? tr("Brand", "Brand") : tr("Influencer", "Influencer")}
            toolbar={
                <PageBar
                    back={`/cont/campanii/${id}`}
                    backLabel={tr("Înapoi la campanie", "Back to the campaign")}
                    title={data ? tr(`Colaborarea cu ${role === "BRAND" ? data.creator.name : data.brand.name}`, `Collaboration with ${role === "BRAND" ? data.creator.name : data.brand.name}`) : tr("Raportul colaborării", "Collaboration report")}
                    subtitle={data ? `${data.campaign.title} · ${data.campaign.product} · ${tr("toate clipurile", "all the clips")}` : tr("Se încarcă…", "Loading…")}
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

            {data && t && (
                <div className="fade-in flex flex-col gap-5">
                    {/* nota colaborării */}
                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                        <Card dark className="flex flex-col justify-between gap-6">
                            <div>
                                <p className="text-sm font-medium text-midnight/70">{tr("Nota colaborării", "Collaboration score")}</p>
                                <p className="mt-2 font-heading text-7xl font-extrabold leading-none tracking-tighter">
                                    {formatScore(data.score)}
                                    <span className="text-2xl text-midnight/50">/10</span>
                                </p>
                            </div>
                            <p className="text-sm text-midnight/70">
                                {data.videosReported === 1 ? tr("din 1 clip raportat", "from 1 reported clip") : tr(`media a ${data.videosReported} clipuri raportate`, `average of ${data.videosReported} reported clips`)} · {data.videosPosted} {tr("din", "of")} {data.videosPlanned} {tr("postate", "posted")}
                            </p>
                        </Card>
                        <Card className="flex flex-col gap-4">
                            <div className="flex flex-wrap items-center gap-3">
                                <span className={`rounded-full px-3 py-1 text-sm font-semibold ${VERDICT_CLS[data.verdict.level]}`}>{data.verdict.label}</span>
                                {data.simulated && <span className="rounded-full bg-paper/10 px-2.5 py-1 text-xs text-paper/70">{tr("cifre simulate", "simulated figures")}</span>}
                            </div>
                            <p className="text-base leading-relaxed">{data.narrative.summary}</p>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="rounded-2xl bg-paper/5 px-4 py-3">
                                    <p className="text-xs text-paper/50">{role === "BRAND" ? tr("Nota generală a influencerului", "The influencer's overall score") : tr("Nota ta în BrandScope", "Your BrandScope score")}</p>
                                    <p className="mt-1 font-heading text-2xl font-extrabold">
                                        {formatScore(data.creator.rating)}
                                        <span className="text-sm text-paper/40">/10</span>
                                    </p>
                                    <p className="mt-1 text-xs text-paper/50">{tr("media clipurilor din toate campaniile", "average of the clips across all campaigns")}</p>
                                </div>
                                <div className="rounded-2xl bg-paper/5 px-4 py-3">
                                    <p className="text-xs text-paper/50">{tr("Onorariu", "Fee")}</p>
                                    <p className="mt-1 font-heading text-2xl font-extrabold">{formatMoney(data.fee)}</p>
                                    {t.costPerThousand !== null && <p className="mt-1 text-xs text-paper/50">{formatMoney(t.costPerThousand)} {tr("la 1.000 de vizualizări", "per 1,000 views")}</p>}
                                </div>
                            </div>
                        </Card>
                    </div>

                    {/* totaluri */}
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric
                            label={tr("Vizualizări, toate clipurile", "Views, all clips")}
                            value={t.views === null ? "–" : formatNumber(t.views)}
                            hint={t.viewsProgress !== null ? tr(`${pct(t.viewsProgress, 0)} din ținta de ${formatNumber(t.targetViews)}`, `${pct(t.viewsProgress, 0)} of the ${formatNumber(t.targetViews)} target`) : tr(`ținta: ${formatNumber(t.targetViews)}`, `target: ${formatNumber(t.targetViews)}`)}
                        />
                        <Metric label={tr("Engagement", "Engagement")} value={t.engagementRate === null ? "–" : pct(t.engagementRate)} />
                        <Metric
                            label={tr("Față de reclame plătite", "Versus paid ads")}
                            value={t.ads.label ?? "–"}
                            hint={t.ads.adViews !== null ? tr(`onorariul în reclame: ~${formatNumber(Math.round(t.ads.adViews))} afișări`, `the fee spent on ads: ~${formatNumber(Math.round(t.ads.adViews))} impressions`) : undefined}
                        />
                        <Metric label={tr("Cerințe îndeplinite", "Requirements met")} value={t.briefPassed === null ? "–" : `${t.briefPassed}/${t.briefTotal}`} hint={tr("verificate de AI în clipuri", "checked by AI in the clips")} />
                        <Metric label={tr("Aprecieri", "Likes")} value={t.likes === null ? "–" : formatNumber(t.likes)} />
                        <Metric label={tr("Comentarii", "Comments")} value={t.comments === null ? "–" : formatNumber(t.comments)} />
                        <Metric label={tr("Click-uri pe link", "Link clicks")} value={t.clicks === null ? "–" : formatNumber(t.clicks)} />
                        <Metric
                            label={`${tr("Folosiri cod", "Code uses")}${data.campaign.discountCode ? ` ${data.campaign.discountCode}` : ""}`}
                            value={t.codeUses === null ? "–" : formatNumber(t.codeUses)}
                            hint={t.codeRevenue !== null ? `${formatMoney(t.codeRevenue)} ${tr("vânzări", "in sales")}` : undefined}
                        />
                    </div>

                    {/* fiecare clip */}
                    <Card className="flex flex-col gap-3">
                        <CardLabel>{tr("Fiecare clip", "Each clip")}</CardLabel>
                        <ul className="flex flex-col divide-y divide-paper/10">
                            {data.videos.map(v => (
                                <li key={`${v.platform}-${v.slotNumber}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold">
                                            {PLATFORM_LABEL[v.platform]} · {tr("clipul", "clip")} {v.slotNumber}
                                            {v.report?.scenario && <span className="ml-2 rounded-full bg-paper/10 px-2 py-0.5 text-xs font-normal text-paper/70">{v.report.scenario}</span>}
                                        </p>
                                        <p className="text-xs text-paper/50">
                                            {v.report
                                                ? [
                                                      v.report.views !== null && `${formatNumber(v.report.views)} ${tr("vizualizări", "views")}`,
                                                      v.report.engagementRate !== null && `engagement ${pct(v.report.engagementRate)}`,
                                                      `${tr("raport", "report")} ${horizon(v.report.hours)}`,
                                                  ]
                                                      .filter(Boolean)
                                                      .join(" · ")
                                                : v.status === "POSTED"
                                                  ? tr(`postat pe ${formatDayLong(v.postedAt!)} · încă fără raport`, `posted on ${formatDayLong(v.postedAt!)} · no report yet`)
                                                  : statusLabel()[v.status] ?? v.status}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        {v.report && (
                                            <>
                                                <span className="font-heading text-xl font-extrabold">
                                                    {formatScore(v.report.score)}
                                                    <span className="text-sm text-paper/40">/10</span>
                                                </span>
                                                <Link to={`/cont/rapoarte/${v.report.id}`} className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-midnight hover:opacity-90">
                                                    {tr("Raportul clipului", "Clip report")}
                                                </Link>
                                            </>
                                        )}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </Card>

                    {/* concluzia */}
                    {(data.narrative.strengths.length > 0 || data.narrative.improvements.length > 0) && (
                        <Card className="flex flex-col gap-4">
                            <div className="flex items-center justify-between gap-2">
                                <CardLabel>{tr("Concluzie", "Conclusion")}</CardLabel>
                                <span className="text-xs text-paper/40">{data.narrative.source === "ai" ? tr("✦ scrisă de AI din cifrele de mai sus", "✦ written by AI from the figures above") : tr("generată automat", "generated automatically")}</span>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                {data.narrative.strengths.length > 0 && (
                                    <div>
                                        <p className="mb-2 text-sm font-semibold text-accent">{tr("Ce a mers", "What worked")}</p>
                                        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-paper/80">
                                            {data.narrative.strengths.map(s => (
                                                <li key={s}>{s}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                                {data.narrative.improvements.length > 0 && (
                                    <div>
                                        <p className="mb-2 text-sm font-semibold">{tr("Ce se poate îmbunătăți", "What can be improved")}</p>
                                        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-paper/80">
                                            {data.narrative.improvements.map(s => (
                                                <li key={s}>{s}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                            <p className="rounded-2xl bg-paper/5 px-4 py-3 text-sm">
                                <strong>{tr("Recomandare", "Recommendation")}:</strong> {data.narrative.recommendation}
                            </p>
                        </Card>
                    )}

                    {role === "BRAND" && <Recommendations campaignId={id} creatorId={creatorId} />}
                </div>
            )}
        </SponsorShell>
    );
}
