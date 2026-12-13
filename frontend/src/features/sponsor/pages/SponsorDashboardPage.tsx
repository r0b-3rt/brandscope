import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import CampaignTable from "@/features/dashboard/CampaignTable";
import Card, { CardLabel } from "@/shared/components/Card";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import DeadlineCalendar from "@/features/dashboard/DeadlineCalendar";
import ScoreChart from "@/features/dashboard/ScoreChart";
import SponsorShell from "@/shared/layout/SponsorShell";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { useAuth } from "@/features/auth/AuthContext";
import { formatMoney, formatScore } from "@/shared/lib/format";
import { asInfluencerCampaigns, getSponsorCampaigns, getSponsorDashboard, scoreHistory } from "@/features/sponsor/sponsor";
import type { SponsorCampaign, SponsorDashboard } from "@/features/sponsor/sponsor";

const MIN_SKELETON_MS = 700;

// Dashboard-ul brandului: deocamdată copia celui de influencer (aceleași chenare și componente), cu datele brandului.
// Ce cifre rămân aici se stabilește ulterior.
export default function SponsorDashboardPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const { t, apiError } = useI18n();
    const [data, setData] = useState<{ dashboard: SponsorDashboard; campaigns: SponsorCampaign[] } | null>(null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setError("");
        try {
            const [dashboard, campaigns] = await Promise.all([getSponsorDashboard(), getSponsorCampaigns(), new Promise(r => setTimeout(r, MIN_SKELETON_MS))]);
            setData({ dashboard, campaigns });
        } catch (e) {
            setError(apiError(e));
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);

    const toCampaigns = () => navigate("/cont/campanii?oferta=noua");
    const invested = data?.campaigns.filter(c => c.status !== "CANCELLED" && c.status !== "DRAFT").reduce((sum, c) => sum + c.budget, 0) ?? 0;
    const history = data ? scoreHistory(data.dashboard, data.campaigns) : [];
    const average = history.length ? history.reduce((sum, h) => sum + h.score, 0) / history.length : null;
    const asRows = data ? asInfluencerCampaigns(data.campaigns) : [];

    // până sosesc datele, tot ecranul e schelet (și bara din stânga), ca totul să apară deodată
    if (!data && !error) return <FullDashboardSkeleton />;

    return (
        <SponsorShell
            hideHeader
            title={t.dash.title}
            subtitle={t.sponsorDash.greeting(user!.organization.name)}
            actions={
                <button
                    type="button"
                    onClick={toCampaigns}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90"
                >
                    <span aria-hidden="true" className="text-lg leading-none">+</span> {t.sponsorDash.newCampaign}
                </button>
            }
        >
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
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Card dark className="flex flex-col justify-between gap-6">
                            <CardLabel dark>{t.sponsorDash.invested}</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{formatMoney(invested)}</p>
                                <p className="mt-1 text-xs text-midnight/70">{t.sponsorDash.investedNote}</p>
                            </div>
                        </Card>

                        <Card className="flex flex-col justify-between gap-6">
                            <CardLabel>{t.dash.activeCampaigns}</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{data.dashboard.activeCampaigns}</p>
                                <p className="mt-1 text-xs text-paper/50">
                                    {data.dashboard.draftCampaigns > 0 ? t.sponsorDash.drafts(data.dashboard.draftCampaigns) : t.sponsorDash.noDrafts}
                                </p>
                            </div>
                        </Card>

                        <Card className="flex flex-col justify-between gap-6">
                            <CardLabel>{t.sponsorDash.avgScore}</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                                    {formatScore(average)}
                                    <span className="text-lg text-paper/40"> / 10</span>
                                </p>
                                <p className="mt-1 text-xs text-paper/50">
                                    {t.sponsorDash.fromReports}{data.dashboard.recentReports.some(r => r.source === "MOCK") ? t.dash.sampleData : ""}
                                </p>
                            </div>
                        </Card>

                        <Card className="flex flex-col justify-between gap-6">
                            <CardLabel>{t.sponsorDash.influencers}</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                                    {data.dashboard.influencerCount}
                                    <span className="text-lg text-paper/40">{t.sponsorDash.accepted}</span>
                                </p>
                                <p className="mt-1 text-xs text-paper/50">
                                    {data.dashboard.pendingInvitations > 0
                                        ? t.sponsorDash.awaiting(data.dashboard.pendingInvitations)
                                        : t.sponsorDash.postedClips(data.dashboard.postedVideos)}
                                </p>
                            </div>
                        </Card>
                    </div>

                    <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
                        <ScoreChart history={history} />
                        <DeadlineCalendar campaigns={asRows} />
                    </div>

                    <CampaignTable className="flex-1" campaigns={asRows} onAdd={toCampaigns} />
                </div>
            )}
        </SponsorShell>
    );
}
