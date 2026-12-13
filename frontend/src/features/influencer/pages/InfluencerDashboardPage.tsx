import { useCallback, useEffect, useState } from "react";
import SponsorShell from "@/shared/layout/SponsorShell";
import AddCampaignModal from "@/features/influencer/components/AddCampaignModal";
import CampaignTable from "@/features/dashboard/CampaignTable";
import Card, { CardLabel } from "@/shared/components/Card";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import DeadlineCalendar from "@/features/dashboard/DeadlineCalendar";
import ScoreChart from "@/features/dashboard/ScoreChart";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { useAuth } from "@/features/auth/AuthContext";
import { formatMoney, formatNumber, formatScore } from "@/shared/lib/format";
import { PLATFORM_LABEL, campaignProgress, getCampaigns, getDashboard } from "@/features/influencer/influencer";
import type { Campaign, Dashboard } from "@/features/influencer/influencer";

const MIN_SKELETON_MS = 700;

// Dashboard-ul influencerului: câștiguri, campanii active, scor, graficul scorului, calendarul termenelor, lista campaniilor.
export default function InfluencerDashboardPage() {
    const { user } = useAuth();
    const { t, apiError } = useI18n();
    const name = user!.organization.name;

    const [data, setData] = useState<{ dashboard: Dashboard; campaigns: Campaign[] } | null>(null);
    const [error, setError] = useState("");
    const [adding, setAdding] = useState(false);

    const load = useCallback(async () => {
        setError("");
        try {
            // scheletul rămâne cel puțin o clipă pe ecran, ca trecerea la dashboard să fie lină și nu un clipit
            const [dashboard, campaigns] = await Promise.all([getDashboard(), getCampaigns(), new Promise(r => setTimeout(r, MIN_SKELETON_MS))]);
            setData({ dashboard, campaigns });
        } catch (e) {
            setError(apiError(e));
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);

    const active = data?.campaigns.filter(c => c.status === "ACTIVE") ?? [];
    const toDeliver = active.reduce((sum, c) => sum + campaignProgress(c).remaining, 0);

    // până sosesc datele, tot ecranul e schelet (și bara din stânga), ca totul să apară deodată
    if (!data && !error) return <FullDashboardSkeleton />;

    return (
        <>
            <SponsorShell hideHeader title={t.dash.title} subtitle={t.dash.influencerGreeting(name)} roleLabel={t.dash.influencerRole}>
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

                    {data && (
                        <div className="flex flex-1 flex-col gap-5">
                            {/* cifrele principale */}
                            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                <Card dark className="flex flex-col justify-between gap-6">
                                    <CardLabel dark>{t.dash.totalEarnings}</CardLabel>
                                    <div>
                                        <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{formatMoney(data.dashboard.earned)}</p>
                                        <p className="mt-1 text-xs text-midnight/70">{t.dash.earningsNote}</p>
                                    </div>
                                </Card>

                                <Card className="flex flex-col justify-between gap-6">
                                    <CardLabel>{t.dash.activeCampaigns}</CardLabel>
                                    <div>
                                        <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{active.length}</p>
                                        <p className="mt-1 text-xs text-paper/50">
                                            {toDeliver > 0 ? t.dash.clipsToDeliver(toDeliver) : t.dash.nothingToDeliver}
                                        </p>
                                    </div>
                                </Card>

                                <Card className="flex flex-col justify-between gap-6">
                                    <CardLabel>{t.dash.overallScore}</CardLabel>
                                    <div>
                                        <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                                            {formatScore(data.dashboard.averageScore)}
                                            <span className="text-lg text-paper/40"> / 10</span>
                                        </p>
                                        <p className="mt-1 text-xs text-paper/50">
                                            {t.dash.avgOfReports}{data.dashboard.scoreSources.includes("MOCK") ? t.dash.sampleData : ""}
                                        </p>
                                    </div>
                                </Card>

                                <Card className="flex flex-col justify-between gap-6">
                                    <CardLabel>{t.dash.bestClip}</CardLabel>
                                    {data.dashboard.bestVideo ? (
                                        <div>
                                            <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                                                {formatNumber(data.dashboard.bestVideo.views)}
                                                <span className="text-lg text-paper/40">{t.dash.views}</span>
                                            </p>
                                            <p className="mt-1 truncate text-xs text-paper/50">
                                                {PLATFORM_LABEL[data.dashboard.bestVideo.platform]} · {data.dashboard.bestVideo.title}
                                            </p>
                                        </div>
                                    ) : (
                                        <p className="text-sm text-paper/50">{t.dash.noClipYet}</p>
                                    )}
                                </Card>
                            </div>

                            {/* graficul scorului + calendarul */}
                            <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
                                <ScoreChart history={data.dashboard.scoreHistory} />
                                <DeadlineCalendar campaigns={data.campaigns} />
                            </div>

                            <CampaignTable className="flex-1" campaigns={data.campaigns} onAdd={() => setAdding(true)} />
                        </div>
                    )}
            </SponsorShell>

            {adding && <AddCampaignModal email={user!.user.email} onClose={() => setAdding(false)} />}
        </>
    );
}
