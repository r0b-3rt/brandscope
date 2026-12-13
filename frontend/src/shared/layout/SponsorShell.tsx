import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthContext";
import { formatDayLong } from "@/shared/lib/format";
import IconRail from "./IconRail";
import { FRAME_H, FRAME_MIN } from "./frame";
import { useI18n } from "@/shared/i18n/LanguageContext";
import LanguageToggle from "@/shared/i18n/LanguageToggle";

// Aceeași structură ca dashboard-ul de influencer: bara din stânga, antetul cu titlu și conținutul.
// Folosit și de influencer (roleLabel „Influencer”): aceeași bară, aceleași tab-uri.
export default function SponsorShell({ title, subtitle, actions, children, roleLabel, hideHeader, toolbar, fit }: {
    title: string; subtitle: string; actions?: ReactNode; children: ReactNode; roleLabel?: string;
    /** fără antet (titlu, mesaj, dată, acțiuni): pe desktop rămâne doar bara din stânga */
    hideHeader?: boolean;
    /** chenarul lung de sus (ex. filtrele de campanii): rămâne fix, iar conținutul de dedesubt derulează */
    toolbar?: ReactNode;
    /** pagina are înălțimea ferestrei, iar conținutul derulează înăuntru (lista de campanii) */
    fit?: boolean;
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
        <div className="fade-in flex min-h-svh items-center justify-center font-sans text-paper">
          <div className="w-full max-w-[96rem] p-3 sm:p-5">
            {/* același cadru ca dashboard-ul; `fit` (lista de campanii): înălțime fixă, iar lista derulează înăuntru */}
            <div className={`grid gap-6 lg:grid-cols-[4.5rem_1fr] ${fit ? `h-[calc(100svh-1.5rem)] grid-rows-[minmax(0,1fr)] ${FRAME_H}` : FRAME_MIN}`}>
                {/* aceeași bară de iconițe ca dashboard-ul (pe mobil dispare, iar tab-urile urcă sub titlu) */}
                <IconRail name={name} role={roleLabel ?? t.dash.brandRole} onSignOut={onSignOut} />

                <main className={`flex min-w-0 flex-col gap-5 ${fit ? "min-h-0" : ""}`}>
                    {hideHeader && (
                        // pe telefon bara din stânga dispare: limba și ieșirea rămân într-o bară mică
                        <div className="flex items-center justify-end gap-3 lg:hidden">
                            <LanguageToggle className="text-sm" />
                            <button type="button" onClick={onSignOut} className="rounded-full border border-paper/20 px-4 py-2.5 text-sm font-medium">
                                {t.dash.out}
                            </button>
                        </div>
                    )}
                    <header className={hideHeader ? "hidden" : "flex flex-wrap items-center justify-between gap-3"}>
                        <div>
                            <h1 className="font-heading text-3xl font-extrabold tracking-tight">{title}</h1>
                            <p className="text-sm text-paper/60">{subtitle}</p>
                        </div>
                        <div className="flex items-center gap-3">
                            <LanguageToggle className="text-sm lg:hidden" />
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

                    {toolbar}

                    {fit ? (
                        // doar lista derulează; chenarul de sus și bara din stânga rămân pe loc
                        <div data-lenis-prevent className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: "none" }}>
                            {children}
                        </div>
                    ) : (
                        children
                    )}
                </main>
            </div>
          </div>
        </div>
    );
}
