import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";

const svg = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
};

const ICONS = {
    dashboard: (
        <svg {...svg}>
            <rect x="3" y="3" width="7.5" height="7.5" rx="1.8" />
            <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8" />
            <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8" />
            <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8" />
        </svg>
    ),
    campanii: (
        <svg {...svg}>
            <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z" />
            <path d="M15 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
        </svg>
    ),
    live: (
        <svg {...svg}>
            <circle cx="12" cy="12" r="2" />
            <path d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8" />
        </svg>
    ),
    festivaluri: (
        <svg {...svg}>
            <path d="M3 20h18M5 20 12 4l7 16" />
            <path d="M12 4v-1M9.5 20l2.5-6 2.5 6" />
        </svg>
    ),
    setari: (
        <svg {...svg}>
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1" />
        </svg>
    ),
    mesaje: (
        <svg {...svg}>
            <path d="M4 5h16v11H9.5L4 20.5V5z" />
        </svg>
    ),
    cont: (
        <svg {...svg}>
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
    ),
    logout: (
        <svg {...svg}>
            <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
            <path d="M16 8l4 4-4 4M20 12H9" />
        </svg>
    ),
};

// Etichetă care apare la hover (și la focus de la tastatură), în dreapta iconiței
function Tip({ children }: { children: ReactNode }) {
    return (
        <span
            role="tooltip"
            className="pointer-events-none absolute left-full top-1/2 z-30 ml-4 -translate-y-1/2 whitespace-nowrap rounded-lg bg-paper px-3 py-1.5 text-xs font-semibold text-midnight opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
        >
            <span aria-hidden="true" className="absolute -left-1 top-1/2 size-2 -translate-y-1/2 rotate-45 bg-paper" />
            {children}
        </span>
    );
}

const item = "group relative grid size-11 place-items-center rounded-2xl transition-colors";

const initials = (name: string) =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(w => w[0]!.toUpperCase())
        .join("");

// Bara verticală din stânga, pe toată înălțimea: profilul și secțiunile (tab-urile) sus, iar jos limba (RO / EN) și deconectarea (roșie).
import { useI18n } from "@/shared/i18n/LanguageContext";
import LanguageToggle from "@/shared/i18n/LanguageToggle";
import { useAuth } from "@/features/auth/AuthContext";
import { navSections } from "./nav";

export default function IconRail({ name, role, onSignOut }: { name: string; role: string; onSignOut: () => void }) {
    const { t } = useI18n();
    // data de azi, în ora României, pe trei rânduri: ziua, luna, anul
    const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(t.locale, { timeZone: "Europe/Bucharest", ...o }).format(new Date());
    const day = fmt({ day: "numeric" });
    const month = fmt({ month: "short" }).replace(".", "");
    const year = fmt({ year: "numeric" });
    // `to` = secțiune gata (link, activă după pagina curentă); fără `to` = „în curând”. Secțiunile depind de tipul contului.
    const { user } = useAuth();
    const SECTIONS = navSections(user?.organization.type ?? "BRAND", t.rail);
    return (
        <aside className="hidden relative lg:flex lg:flex-col lg:items-center lg:gap-6 lg:rounded-3xl lg:border lg:border-paper/15 lg:pb-[28px] lg:pt-[39px]">
            {/* profil */}
            <div className="group relative grid size-11 place-items-center rounded-full bg-accent text-sm font-semibold text-midnight">
                {initials(name)}
                <Tip>
                    {name} · {role}
                </Tip>
            </div>

            {/* secțiunile */}
            <nav aria-label={t.rail.dashboard} className="flex flex-col gap-2">
                {SECTIONS.map(s =>
                    s.to ? (
                        <NavLink
                            key={s.key}
                            to={s.to}
                            end={s.end}
                            aria-label={s.label}
                            className={({ isActive }) =>
                                `${item} outline-none ${isActive ? "border border-paper/25 bg-paper/10 text-paper" : "text-paper/60 hover:bg-paper/5 hover:text-paper focus-visible:text-paper"}`
                            }
                        >
                            {ICONS[s.key]}
                            <Tip>{s.label}</Tip>
                        </NavLink>
                    ) : (
                        <span
                            key={s.key}
                            tabIndex={0}
                            aria-label={`${s.label} (${t.rail.soon})`}
                            aria-disabled
                            className={`${item} outline-none text-paper/40 hover:bg-paper/5 hover:text-paper/70 focus-visible:text-paper/70`}
                        >
                            {ICONS[s.key]}
                            <Tip>{`${s.label} · ${t.rail.soon}`}</Tip>
                        </span>
                    ),
                )}
            </nav>

            {/* data de azi, exact în centrul barei */}
            <div aria-label={`${day} ${month} ${year}`} className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center leading-none">
                <span className="font-heading text-2xl font-extrabold tabular-nums">{day}</span>
                <span className="mt-1.5 text-[0.65rem] font-semibold uppercase tracking-widest text-paper/70">{month}</span>
                <span className="mt-1 text-[0.6rem] tabular-nums tracking-wider text-paper/40">{year}</span>
            </div>

            {/* jos: limba și deconectarea */}
            <div className="mt-auto flex flex-col items-center gap-6">
                <LanguageToggle vertical />
            <button
                type="button"
                onClick={onSignOut}
                aria-label={t.rail.signOut}
                className={`${item} text-red-400 outline-none hover:bg-red-500/15 hover:text-red-300 focus-visible:bg-red-500/15`}
            >
                {ICONS.logout}
                <Tip>{t.rail.signOut}</Tip>
            </button>
            </div>
        </aside>
    );
}
