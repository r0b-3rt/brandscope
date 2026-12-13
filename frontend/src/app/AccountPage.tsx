import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import AuthShell from "@/features/auth/components/AuthShell";
import FormAlert from "@/features/auth/components/FormAlert";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { useAuth } from "@/features/auth/AuthContext";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import CampaignWorkspacePage from "@/features/campaigns/pages/CampaignWorkspacePage";
import ReportPage from "@/features/campaigns/pages/ReportPage";
import CollaborationPage from "@/features/campaigns/pages/CollaborationPage";
import FestivalCampaignsPage from "@/features/festival/pages/FestivalCampaignsPage";
import FestivalDashboardPage from "@/features/festival/pages/FestivalDashboardPage";
import FestivalSettingsPage from "@/features/festival/pages/FestivalSettingsPage";
import LivePage from "@/features/live/pages/LivePage";
import MyFestivalsPage from "@/features/live/pages/MyFestivalsPage";
import AdminPage from "@/features/admin/AdminPage";
import InfluencerCampaignsPage from "@/features/influencer/pages/InfluencerCampaignsPage";
import InfluencerDashboardPage from "@/features/influencer/pages/InfluencerDashboardPage";
import SponsorCampaignsPage from "@/features/sponsor/pages/SponsorCampaignsPage";
import SponsorDashboardPage from "@/features/sponsor/pages/SponsorDashboardPage";

// Pagina de după autentificare. Deocamdată arată cine ești; dashboard-urile fiecărui tip de cont vin ulterior.
export default function AccountPage({ section = "dashboard" }: { section?: "dashboard" | "campaigns" | "workspace" | "report" | "collaboration" | "live" | "festivals" | "festivalSettings" }) {
    const { user, loading, signOut } = useAuth();
    const navigate = useNavigate();
    const { t, apiError } = useI18n();
    const [error, setError] = useState("");

    // cât verificăm sesiunea (de exemplu la reîncărcarea paginii), arătăm scheletul dashboard-ului, nu un ecran gol
    if (loading) return <FullDashboardSkeleton />;
    if (!user) return <Navigate to="/login" replace />;
    // influencerii au dashboard propriu; sponsorii și festivalele au deocamdată doar pagina simplă de mai jos
    // pagina unei campanii (clipuri, aprobări, rapoarte) e aceeași pentru brand și influencer
    // live-ul festivalurilor e comun pentru toate tipurile de cont
    if (section === "live") return <LivePage />;
    // echipa BrandScope: panoul de festivaluri
    if (user.organization.type === "ADMIN") return <AdminPage />;
    if (section === "festivals" && (user.organization.type === "BRAND" || user.organization.type === "CREATOR")) return <MyFestivalsPage />;
    if (section === "festivalSettings" && user.organization.type === "FESTIVAL") return <FestivalSettingsPage />;
    if (section === "workspace" && user.organization.type !== "FESTIVAL") return <CampaignWorkspacePage />;
    if (section === "report" && user.organization.type !== "FESTIVAL") return <ReportPage />;
    if (section === "collaboration" && user.organization.type !== "FESTIVAL") return <CollaborationPage />;
    if (user.organization.type === "CREATOR") return section === "campaigns" ? <InfluencerCampaignsPage /> : <InfluencerDashboardPage />;
    // brandurile au dashboard și tab-ul de campanii (oferte)
    if (user.organization.type === "BRAND") return section === "campaigns" ? <SponsorCampaignsPage /> : <SponsorDashboardPage />;

    // festivalul: dashboard-ul (branduri, influenceri, trafic) și tab-ul de campanii
    if (user.organization.type === "FESTIVAL") return section === "campaigns" ? <FestivalCampaignsPage /> : section === "dashboard" ? <FestivalDashboardPage /> : <Navigate to="/" replace />;

    const rows: [string, string][] = [
        [t.account.rows.type, t.account.orgLabels[user.organization.type]],
        [t.account.rows.name, user.organization.name],
        [t.account.rows.email, user.user.email],
    ];

    const onSignOut = async () => {
        try {
            await signOut();
            navigate("/", { replace: true });
        } catch (err) {
            setError(apiError(err));
        }
    };

    return (
        <AuthShell>
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                    {t.account.greeting}, {user.organization.name}<span className="text-accent">.</span>
                </h1>
                <p className="text-base text-paper/60">{t.account.signedIn}</p>
            </div>

            <dl className="flex flex-col divide-y divide-paper/10 rounded-xl border border-paper/15">
                {rows.map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-4 px-4 py-3">
                        <dt className="text-xs font-medium uppercase tracking-widest text-paper/50">{k}</dt>
                        <dd className="truncate text-right text-sm text-paper">{v}</dd>
                    </div>
                ))}
            </dl>

            {error && <FormAlert>{error}</FormAlert>}
            <button
                type="button"
                onClick={onSignOut}
                className="inline-flex h-14 w-full items-center justify-center rounded-xl border border-paper/20 px-8 text-base font-medium transition-colors hover:border-accent"
            >
                {t.account.signOut}
            </button>
        </AuthShell>
    );
}
