import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import Card, { CardLabel } from "@/shared/components/Card";
import SponsorShell from "@/shared/layout/SponsorShell";
import { errorMessage } from "@/shared/lib/api";
import { useAuth } from "@/features/auth/AuthContext";
import { formatDayLong, formatMoney, formatNumber, formatScore } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import { getCollaboration, getRecommendations } from "@/features/campaigns/workspace";
import type { Collaboration, Recommendation, Role } from "@/features/campaigns/workspace";

// Raportul întregii colaborări cu un influencer: nota colaborării, totalurile tuturor clipurilor, fiecare clip cu nota lui,
// concluzia și (pentru brand) ce alți influenceri merită încercați data viitoare.

const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits).replace(".", ",")}%`;
const VERDICT_CLS: Record<Collaboration["verdict"]["level"], string> = {
    AGAIN: "bg-accent text-midnight",
    MAYBE: "bg-paper text-midnight",
    NO: "bg-red-500/20 text-red-200",
    PENDING: "bg-paper/10 text-paper/70",
};
const STATUS_LABEL: Record<string, string> = {
    EMPTY: "neurcat", UPLOADED: "se verifică", ANALYZING: "se verifică", ANALYZED: "verificat", ANALYSIS_FAILED: "verificare manuală",
    SENT: "la brand", CHANGES_REQUESTED: "modificări cerute", APPROVED: "aprobat, nepostat", POSTED: "postat",
};
const horizon = (h: number) => (h >= 160 ? "la 7 zile" : h >= 22 ? `la ${Math.round(h)} de ore` : h >= 1 ? `la ${Math.round(h)} ore` : "imediat după postare");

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
                <CardLabel>Pe cine să încerci data viitoare</CardLabel>
                <p className="mt-1 text-xs text-paper/50">Influenceri potriviți pentru brand și pentru platformele campaniei, comparați cu această colaborare.</p>
            </div>
            {error && <p className="text-sm text-red-300">{error}</p>}
            {!items && !error && <div className="h-32 animate-pulse rounded-2xl bg-paper/5" />}
            {items && items.length === 0 && <p className="text-sm text-paper/60">Momentan nu sunt alți influenceri potriviți.</p>}
            {items && items.length > 0 && (
                <ul className="grid gap-3 lg:grid-cols-3">
                    {items.map(c => (
                        <li key={c.id} className="flex flex-col gap-2 rounded-2xl border border-paper/15 p-4">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="truncate font-semibold">{c.name}</p>
                                    <p className="text-xs text-paper/50">
                                        {[c.niche, c.accounts[0] && `${formatNumber(c.accounts[0].followers ?? 0)} pe ${PLATFORM_LABEL[c.accounts[0].platform] ?? c.accounts[0].platform}`].filter(Boolean).join(" · ")}
                                    </p>
                                </div>
                                <span className="shrink-0 rounded-full bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent">{c.matchScore}% potrivire</span>
                            </div>
                            <p className="text-sm text-paper/80">{c.why}</p>
                            <p className="mt-auto text-xs text-paper/50">Nota BrandScope: {c.rating == null ? "încă fără notă" : `${formatScore(c.rating)}/10`}</p>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

export default function CollaborationPage() {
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

    return (
        <SponsorShell
            title={data ? `Colaborarea cu ${role === "BRAND" ? data.creator.name : data.brand.name}` : "Raportul colaborării"}
            subtitle={data ? `${data.campaign.title} · ${data.campaign.product} · toate clipurile` : "Se încarcă…"}
            roleLabel={role === "BRAND" ? "Brand" : "Influencer"}
        >
            <Link to={`/cont/campanii/${id}`} className="self-start text-sm text-paper/60 hover:text-paper">
                ← Înapoi la campanie
            </Link>

            {error && (
                <Card>
                    <p role="alert" className="text-sm text-red-300">
                        {error}
                    </p>
                </Card>
            )}
            {!data && !error && <div className="h-96 animate-pulse rounded-3xl border border-paper/10 bg-paper/[0.04]" />}

            {data && t && (
                <div className="fade-in flex flex-col gap-5">
                    {/* nota colaborării */}
                    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                        <Card dark className="flex flex-col justify-between gap-6">
                            <div>
                                <p className="text-sm font-medium text-midnight/70">Nota colaborării</p>
                                <p className="mt-2 font-heading text-7xl font-extrabold leading-none tracking-tighter">
                                    {formatScore(data.score)}
                                    <span className="text-2xl text-midnight/50">/10</span>
                                </p>
                            </div>
                            <p className="text-sm text-midnight/70">
                                {data.videosReported === 1 ? "din 1 clip raportat" : `media a ${data.videosReported} clipuri raportate`} · {data.videosPosted} din {data.videosPlanned} postate
                            </p>
                        </Card>
                        <Card className="flex flex-col gap-4">
                            <div className="flex flex-wrap items-center gap-3">
                                <span className={`rounded-full px-3 py-1 text-sm font-semibold ${VERDICT_CLS[data.verdict.level]}`}>{data.verdict.label}</span>
                                {data.simulated && <span className="rounded-full bg-paper/10 px-2.5 py-1 text-xs text-paper/70">cifre simulate</span>}
                            </div>
                            <p className="text-base leading-relaxed">{data.narrative.summary}</p>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="rounded-2xl bg-paper/5 px-4 py-3">
                                    <p className="text-xs text-paper/50">{role === "BRAND" ? "Nota generală a influencerului" : "Nota ta în BrandScope"}</p>
                                    <p className="mt-1 font-heading text-2xl font-extrabold">
                                        {formatScore(data.creator.rating)}
                                        <span className="text-sm text-paper/40">/10</span>
                                    </p>
                                    <p className="mt-1 text-xs text-paper/50">media clipurilor din toate campaniile</p>
                                </div>
                                <div className="rounded-2xl bg-paper/5 px-4 py-3">
                                    <p className="text-xs text-paper/50">Onorariu</p>
                                    <p className="mt-1 font-heading text-2xl font-extrabold">{formatMoney(data.fee)}</p>
                                    {t.costPerThousand !== null && <p className="mt-1 text-xs text-paper/50">{formatMoney(t.costPerThousand)} la 1.000 de vizualizări</p>}
                                </div>
                            </div>
                        </Card>
                    </div>

                    {/* totaluri */}
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric
                            label="Vizualizări, toate clipurile"
                            value={t.views === null ? "–" : formatNumber(t.views)}
                            hint={t.viewsProgress !== null ? `${pct(t.viewsProgress, 0)} din ținta de ${formatNumber(t.targetViews)}` : `ținta: ${formatNumber(t.targetViews)}`}
                        />
                        <Metric label="Engagement" value={t.engagementRate === null ? "–" : pct(t.engagementRate)} />
                        <Metric
                            label="Față de reclame plătite"
                            value={t.ads.label ?? "–"}
                            hint={t.ads.adViews !== null ? `onorariul în reclame: ~${formatNumber(Math.round(t.ads.adViews))} afișări` : undefined}
                        />
                        <Metric label="Cerințe îndeplinite" value={t.briefPassed === null ? "–" : `${t.briefPassed}/${t.briefTotal}`} hint="verificate de AI în clipuri" />
                        <Metric label="Aprecieri" value={t.likes === null ? "–" : formatNumber(t.likes)} />
                        <Metric label="Comentarii" value={t.comments === null ? "–" : formatNumber(t.comments)} />
                        <Metric label="Click-uri pe link" value={t.clicks === null ? "–" : formatNumber(t.clicks)} />
                        <Metric
                            label={`Folosiri cod${data.campaign.discountCode ? ` ${data.campaign.discountCode}` : ""}`}
                            value={t.codeUses === null ? "–" : formatNumber(t.codeUses)}
                            hint={t.codeRevenue !== null ? `${formatMoney(t.codeRevenue)} vânzări` : undefined}
                        />
                    </div>

                    {/* fiecare clip */}
                    <Card className="flex flex-col gap-3">
                        <CardLabel>Fiecare clip</CardLabel>
                        <ul className="flex flex-col divide-y divide-paper/10">
                            {data.videos.map(v => (
                                <li key={`${v.platform}-${v.slotNumber}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold">
                                            {PLATFORM_LABEL[v.platform]} · clipul {v.slotNumber}
                                            {v.report?.scenario && <span className="ml-2 rounded-full bg-paper/10 px-2 py-0.5 text-xs font-normal text-paper/70">{v.report.scenario}</span>}
                                        </p>
                                        <p className="text-xs text-paper/50">
                                            {v.report
                                                ? [
                                                      v.report.views !== null && `${formatNumber(v.report.views)} vizualizări`,
                                                      v.report.engagementRate !== null && `engagement ${pct(v.report.engagementRate)}`,
                                                      `raport ${horizon(v.report.hours)}`,
                                                  ]
                                                      .filter(Boolean)
                                                      .join(" · ")
                                                : v.status === "POSTED"
                                                  ? `postat pe ${formatDayLong(v.postedAt!)} · încă fără raport`
                                                  : STATUS_LABEL[v.status] ?? v.status}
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
                                                    Raportul clipului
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
                                <CardLabel>Concluzie</CardLabel>
                                <span className="text-xs text-paper/40">{data.narrative.source === "ai" ? "✦ scrisă de AI din cifrele de mai sus" : "generată automat"}</span>
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                {data.narrative.strengths.length > 0 && (
                                    <div>
                                        <p className="mb-2 text-sm font-semibold text-accent">Ce a mers</p>
                                        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-paper/80">
                                            {data.narrative.strengths.map(s => (
                                                <li key={s}>{s}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                                {data.narrative.improvements.length > 0 && (
                                    <div>
                                        <p className="mb-2 text-sm font-semibold">Ce se poate îmbunătăți</p>
                                        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-paper/80">
                                            {data.narrative.improvements.map(s => (
                                                <li key={s}>{s}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                            <p className="rounded-2xl bg-paper/5 px-4 py-3 text-sm">
                                <strong>Recomandare:</strong> {data.narrative.recommendation}
                            </p>
                        </Card>
                    )}

                    {role === "BRAND" && <Recommendations campaignId={id} creatorId={creatorId} />}
                </div>
            )}
        </SponsorShell>
    );
}
