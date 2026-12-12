import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import AddCampaignModal from "../../components/dashboard/AddCampaignModal";
import CampaignTable from "../../components/dashboard/CampaignTable";
import Card, { CardLabel } from "../../components/dashboard/Card";
import { MainSkeleton } from "../../components/dashboard/DashboardSkeleton";
import DeadlineCalendar from "../../components/dashboard/DeadlineCalendar";
import ScoreChart from "../../components/dashboard/ScoreChart";
import { errorMessage } from "../../lib/api";
import { useAuth } from "../../lib/AuthContext";
import { formatDayLong, formatMoney, formatNumber, formatScore } from "../../lib/format";
import { PLATFORM_LABEL, campaignProgress, getCampaigns, getDashboard } from "../../lib/influencer";
import type { Campaign, Dashboard } from "../../lib/influencer";

const NAV: { label: string; to?: string }[] = [{ label: "Dashboard", to: "/cont" }, { label: "Campanii", to: "/cont/campanii" }, { label: "Mesaje" }, { label: "Cont" }];
const MIN_SKELETON_MS = 700;

const initials = (name: string) =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(w => w[0]!.toUpperCase())
        .join("");

// Dashboard-ul influencerului: câștiguri, campanii active, scor, graficul scorului, calendarul termenelor, lista campaniilor.
export default function InfluencerDashboardPage() {
    const { user, signOut } = useAuth();
    const navigate = useNavigate();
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
            setError(errorMessage(e));
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);

    const onSignOut = async () => {
        await signOut();
        navigate("/", { replace: true });
    };

    const active = data?.campaigns.filter(c => c.status === "ACTIVE") ?? [];
    const toDeliver = active.reduce((t, c) => t + campaignProgress(c).remaining, 0);

    return (
        <div className="min-h-svh font-sans text-paper">
            <div className="mx-auto grid max-w-[96rem] gap-6 p-3 sm:p-5 lg:grid-cols-[14rem_1fr]">
                {/* bara din stânga (pe mobil dispare, iar acțiunile urcă în antet) */}
                <aside className="hidden flex-col justify-between gap-8 py-2 lg:sticky lg:top-5 lg:flex lg:h-[calc(100svh-2.5rem)]">
                    <div className="flex flex-col gap-8">
                        <Link to="/" className="font-brand text-3xl leading-none">
                            BrandScope<span className="text-accent">.</span>
                        </Link>
                        <nav aria-label="Dashboard" className="flex flex-col gap-1">
                            {NAV.map(item =>
                                item.to ? (
                                    <NavLink
                                        key={item.label}
                                        to={item.to}
                                        end
                                        className={({ isActive }) =>
                                            `flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-medium transition-colors ${
                                                isActive ? "border border-paper/15 bg-paper/5" : "text-paper/60 hover:bg-paper/5 hover:text-paper"
                                            }`
                                        }
                                    >
                                        {item.label}
                                    </NavLink>
                                ) : (
                                    <span key={item.label} aria-disabled className="flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-medium text-paper/40">
                                        {item.label}
                                        <span className="rounded-full bg-paper/10 px-2 py-0.5 text-[0.65rem] uppercase tracking-wide">curând</span>
                                    </span>
                                ),
                            )}
                        </nav>
                    </div>

                    <div className="flex flex-col gap-3">
                        <div className="flex items-center gap-3 rounded-2xl border border-paper/15 p-3">
                            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-midnight">{initials(name)}</span>
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">{name}</p>
                                <p className="truncate text-xs text-paper/50">Influencer</p>
                            </div>
                        </div>
                        <button type="button" onClick={onSignOut} className="rounded-2xl px-4 py-3 text-left text-sm font-medium text-paper/60 transition-colors hover:bg-paper/10 hover:text-paper">
                            Deconectează-te
                        </button>
                    </div>
                </aside>

                <main className="flex min-w-0 flex-col gap-5">
                    <header className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h1 className="font-heading text-3xl font-extrabold tracking-tight">Dashboard</h1>
                            <p className="text-sm text-paper/60">Salut, {name}. Iată cum stai.</p>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className="hidden rounded-full border border-paper/20 px-4 py-2.5 text-sm font-medium sm:inline">{formatDayLong(new Date())}</span>
                            <button
                                type="button"
                                onClick={() => setAdding(true)}
                                className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90"
                            >
                                <span aria-hidden="true" className="text-lg leading-none">+</span> Adaugă campanie
                            </button>
                            <button type="button" onClick={onSignOut} className="rounded-full border border-paper/20 px-4 py-2.5 text-sm font-medium lg:hidden">
                                Ieși
                            </button>
                        </div>
                    </header>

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
                            {/* cifrele principale */}
                            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                <Card dark className="flex flex-col justify-between gap-6">
                                    <CardLabel dark>Câștiguri totale</CardLabel>
                                    <div>
                                        <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{formatMoney(data.dashboard.earned)}</p>
                                        <p className="mt-1 text-xs text-midnight/70">Din campaniile în care ai postat tot ce aveai de livrat</p>
                                    </div>
                                </Card>

                                <Card className="flex flex-col justify-between gap-6">
                                    <CardLabel>Campanii active</CardLabel>
                                    <div>
                                        <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">{active.length}</p>
                                        <p className="mt-1 text-xs text-paper/50">
                                            {toDeliver > 0 ? `${toDeliver} ${toDeliver === 1 ? "clip" : "clipuri"} de livrat` : "Nimic de livrat acum"}
                                        </p>
                                    </div>
                                </Card>

                                <Card className="flex flex-col justify-between gap-6">
                                    <CardLabel>Scor general</CardLabel>
                                    <div>
                                        <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                                            {formatScore(data.dashboard.averageScore)}
                                            <span className="text-lg text-paper/40"> / 10</span>
                                        </p>
                                        <p className="mt-1 text-xs text-paper/50">
                                            Media rapoartelor tale{data.dashboard.scoreSources.includes("MOCK") ? " · date de exemplu" : ""}
                                        </p>
                                    </div>
                                </Card>

                                <Card className="flex flex-col justify-between gap-6">
                                    <CardLabel>Cel mai bun clip</CardLabel>
                                    {data.dashboard.bestVideo ? (
                                        <div>
                                            <p className="font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
                                                {formatNumber(data.dashboard.bestVideo.views)}
                                                <span className="text-lg text-paper/40"> vizualizări</span>
                                            </p>
                                            <p className="mt-1 truncate text-xs text-paper/50">
                                                {PLATFORM_LABEL[data.dashboard.bestVideo.platform]} · {data.dashboard.bestVideo.title}
                                            </p>
                                        </div>
                                    ) : (
                                        <p className="text-sm text-paper/50">Încă niciun clip măsurat.</p>
                                    )}
                                </Card>
                            </div>

                            {/* graficul scorului + calendarul */}
                            <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
                                <ScoreChart history={data.dashboard.scoreHistory} />
                                <DeadlineCalendar campaigns={data.campaigns} />
                            </div>

                            <CampaignTable campaigns={data.campaigns} onAdd={() => setAdding(true)} />
                        </div>
                    )}
                </main>
            </div>

            {adding && <AddCampaignModal email={user!.user.email} onClose={() => setAdding(false)} />}
        </div>
    );
}
