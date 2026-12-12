import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import CampaignTable from "../../components/dashboard/CampaignTable";
import Card, { CardLabel } from "../../components/dashboard/Card";
import { MainSkeleton } from "../../components/dashboard/DashboardSkeleton";
import DeadlineCalendar from "../../components/dashboard/DeadlineCalendar";
import ScoreChart from "../../components/dashboard/ScoreChart";
import SponsorShell from "../../components/sponsor/SponsorShell";
import { errorMessage } from "../../lib/api";
import { useAuth } from "../../lib/AuthContext";
import { formatMoney, formatScore } from "../../lib/format";
import { asInfluencerCampaigns, getSponsorCampaigns, getSponsorDashboard, scoreHistory } from "../../lib/sponsor";
import type { SponsorCampaign, SponsorDashboard } from "../../lib/sponsor";

const MIN_SKELETON_MS = 700;

// Dashboard-ul brandului: deocamdată copia celui de influencer (aceleași chenare și componente), cu datele brandului.
// Ce cifre rămân aici se stabilește ulterior.
export default function SponsorDashboardPage() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [data, setData] = useState<{ dashboard: SponsorDashboard; campaigns: SponsorCampaign[] } | null>(null);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setError("");
        try {
            const [dashboard, campaigns] = await Promise.all([getSponsorDashboard(), getSponsorCampaigns(), new Promise(r => setTimeout(r, MIN_SKELETON_MS))]);
            setData({ dashboard, campaigns });
        } catch (e) {
            setError(errorMessage(e));
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);

    const toCampaigns = () => navigate("/cont/campanii?oferta=noua");
    const invested = data?.campaigns.filter(c => c.status !== "CANCELLED" && c.status !== "DRAFT").reduce((t, c) => t + c.budget, 0) ?? 0;
    const history = data ? scoreHistory(data.dashboard, data.campaigns) : [];
    const average = history.length ? history.reduce((t, h) => t + h.score, 0) / history.length : null;
    const asRows = data ? asInfluencerCampaigns(data.campaigns) : [];

    return (
        <SponsorShell
            title="Dashboard"
            subtitle={`Salut, ${user!.organization.name}. Iată cum stau campaniile tale.`}
            actions={
                <button
                    type="button"
                    onClick={toCampaigns}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90"
                >
                    <span aria-hidden="true" className="text-lg leading-none">+</span> Campanie nouă
                </button>
            }
        >
            {error && (
                <Card className="flex items-center justify-between gap-4">
                    <p role="alert" className="text-sm text-red-300">
                        {error}
                    </p>
                    <button type="button" onClick={() => void load()} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-midnight">
                        Încearcă din nou
                    </button>
                </Card>
            )}

            {!data && !error && <MainSkeleton />}

            {data && (
                <div className="fade-in flex flex-col gap-5">
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Card dark className="flex flex-col justify-between gap-6">
                            <CardLabel dark>Buget investit</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{formatMoney(invested)}</p>
                                <p className="mt-1 text-xs text-midnight/70">În campaniile publicate</p>
                            </div>
                        </Card>

                        <Card className="flex flex-col justify-between gap-6">
                            <CardLabel>Campanii active</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{data.dashboard.activeCampaigns}</p>
                                <p className="mt-1 text-xs text-paper/50">
                                    {data.dashboard.draftCampaigns > 0 ? `${data.dashboard.draftCampaigns} în ciornă` : "Nicio ciornă"}
                                </p>
                            </div>
                        </Card>

                        <Card className="flex flex-col justify-between gap-6">
                            <CardLabel>Scor mediu</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                                    {formatScore(average)}
                                    <span className="text-lg text-paper/40"> / 10</span>
                                </p>
                                <p className="mt-1 text-xs text-paper/50">
                                    Din ultimele rapoarte{data.dashboard.recentReports.some(r => r.source === "MOCK") ? " · date de exemplu" : ""}
                                </p>
                            </div>
                        </Card>

                        <Card className="flex flex-col justify-between gap-6">
                            <CardLabel>Influenceri</CardLabel>
                            <div>
                                <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                                    {data.dashboard.influencerCount}
                                    <span className="text-lg text-paper/40"> au acceptat</span>
                                </p>
                                <p className="mt-1 text-xs text-paper/50">
                                    {data.dashboard.pendingInvitations > 0
                                        ? `${data.dashboard.pendingInvitations} ${data.dashboard.pendingInvitations === 1 ? "invitație așteaptă" : "invitații așteaptă"} răspuns`
                                        : `${data.dashboard.postedVideos} clipuri postate`}
                                </p>
                            </div>
                        </Card>
                    </div>

                    <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
                        <ScoreChart history={history} />
                        <DeadlineCalendar campaigns={asRows} />
                    </div>

                    <CampaignTable campaigns={asRows} onAdd={toCampaigns} />
                </div>
            )}
        </SponsorShell>
    );
}
