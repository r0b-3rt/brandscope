import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthContext";
import { formatDayLong } from "@/shared/lib/format";
import IconRail from "./IconRail";
import { useI18n } from "@/shared/i18n/LanguageContext";
import LanguageToggle from "@/shared/i18n/LanguageToggle";

// Aceeași structură ca dashboard-ul de influencer: bara din stânga, antetul cu titlu și conținutul.
// Folosit și de influencer (roleLabel „Influencer”): aceeași bară, aceleași tab-uri.
export default function SponsorShell({ title, subtitle, actions, children, roleLabel }: {
    title: string; subtitle: string; actions?: ReactNode; children: ReactNode; roleLabel?: string;
}) {
    const { user, signOut } = useAuth();
    const navigate = useNavigate();
    const { t } = useI18n();
    const NAV: { label: string; to?: string }[] = [
        { label: t.rail.dashboard, to: "/" },
        { label: t.rail.campaigns, to: "/cont/campanii" },
        { label: t.rail.messages },
        { label: t.rail.account },
    ];
    const name = user!.organization.name;

    const onSignOut = async () => {
        await signOut();
        navigate("/", { replace: true });
    };

    return (
        <div className="min-h-svh font-sans text-paper">
            <div className="mx-auto grid max-w-[96rem] gap-6 p-3 sm:p-5 lg:grid-cols-[4.5rem_1fr]">
                {/* aceeași bară de iconițe ca dashboard-ul (pe mobil dispare, iar tab-urile urcă sub titlu) */}
                <IconRail name={name} role={roleLabel ?? t.dash.brandRole} onSignOut={onSignOut} />

                <main className="flex min-w-0 flex-col gap-5">
                    <header className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h1 className="font-heading text-3xl font-extrabold tracking-tight">{title}</h1>
                            <p className="text-sm text-paper/60">{subtitle}</p>
                        </div>
                        <div className="flex items-center gap-3">
                            <LanguageToggle className="text-sm" />
                            <span className="hidden rounded-full border border-paper/20 px-4 py-2.5 text-sm font-medium sm:inline">{formatDayLong(new Date())}</span>
                            {actions}
                            <button type="button" onClick={onSignOut} className="rounded-full border border-paper/20 px-4 py-2.5 text-sm font-medium lg:hidden">
                                {t.dash.out}
                            </button>
                        </div>
                    </header>

                    {/* pe mobil bara din stânga dispare: tab-urile urcă aici */}
                    <nav aria-label={t.dash.sections} className="flex gap-2 lg:hidden">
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
