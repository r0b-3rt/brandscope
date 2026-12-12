import type { ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../../lib/AuthContext";
import { formatDayLong } from "../../lib/format";

// Aceeași structură ca dashboard-ul de influencer: bara din stânga, antetul cu titlu și conținutul.
const NAV: { label: string; to?: string }[] = [
    { label: "Dashboard", to: "/cont" },
    { label: "Campanii", to: "/cont/campanii" },
    { label: "Mesaje" },
    { label: "Cont" },
];

const initials = (name: string) =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(w => w[0]!.toUpperCase())
        .join("");

// Folosit și de influencer (roleLabel „Influencer”): aceeași bară, aceleași tab-uri.
export default function SponsorShell({ title, subtitle, actions, children, roleLabel = "Brand" }: {
    title: string; subtitle: string; actions?: ReactNode; children: ReactNode; roleLabel?: string;
}) {
    const { user, signOut } = useAuth();
    const navigate = useNavigate();
    const name = user!.organization.name;

    const onSignOut = async () => {
        await signOut();
        navigate("/", { replace: true });
    };

    return (
        <div className="min-h-svh font-sans text-paper">
            <div className="mx-auto grid max-w-[96rem] gap-6 p-3 sm:p-5 lg:grid-cols-[14rem_1fr]">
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
                                <p className="truncate text-xs text-paper/50">{roleLabel}</p>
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
                            <h1 className="font-heading text-3xl font-extrabold tracking-tight">{title}</h1>
                            <p className="text-sm text-paper/60">{subtitle}</p>
                        </div>
                        <div className="flex items-center gap-3">
                            <span className="hidden rounded-full border border-paper/20 px-4 py-2.5 text-sm font-medium sm:inline">{formatDayLong(new Date())}</span>
                            {actions}
                            <button type="button" onClick={onSignOut} className="rounded-full border border-paper/20 px-4 py-2.5 text-sm font-medium lg:hidden">
                                Ieși
                            </button>
                        </div>
                    </header>

                    {/* pe mobil bara din stânga dispare: tab-urile urcă aici */}
                    <nav aria-label="Secțiuni" className="flex gap-2 lg:hidden">
                        {NAV.filter(i => i.to).map(item => (
                            <NavLink
                                key={item.label}
                                to={item.to!}
                                end
                                className={({ isActive }) => `rounded-full px-4 py-2 text-sm font-medium ${isActive ? "bg-paper text-midnight" : "border border-paper/20 text-paper/70"}`}
                            >
                                {item.label}
                            </NavLink>
                        ))}
                    </nav>

                    {children}
                </main>
            </div>
        </div>
    );
}
