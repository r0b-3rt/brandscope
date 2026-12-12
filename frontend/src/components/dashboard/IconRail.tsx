import type { ReactNode } from "react";
import { Link } from "react-router-dom";

const svg = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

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

// Bara verticală din stânga, pe toată înălțimea: profilul sus, secțiunile la mijloc, deconectarea (roșie) jos.
import { useI18n } from "../../i18n/LanguageContext";

type Key = "dashboard" | "campanii" | "mesaje" | "cont";

// `links` = secțiunile care duc undeva; `current` = secțiunea deschisă acum
export default function IconRail({ name, role, onSignOut, links = {}, current = "dashboard" }: { name: string; role: string; onSignOut: () => void; links?: Partial<Record<Key, string>>; current?: Key }) {
    const { t } = useI18n();
    const SECTIONS: { key: Key; label: string; active: boolean; to?: string }[] = (
        [
            ["dashboard", t.rail.dashboard],
            ["campanii", t.rail.campaigns],
            ["mesaje", t.rail.messages],
            ["cont", t.rail.account],
        ] as [Key, string][]
    ).map(([key, label]) => ({ key, label, active: key === current, to: links[key] }));
    return (
        <aside className="hidden lg:sticky lg:top-5 lg:flex lg:h-[calc(100svh-2.5rem)] lg:flex-col lg:items-center lg:justify-between lg:self-start lg:rounded-3xl lg:border lg:border-paper/15 lg:py-4">
            {/* profil */}
            <div className="group relative grid size-11 place-items-center rounded-full bg-accent text-sm font-semibold text-midnight">
                {initials(name)}
                <Tip>
                    {name} · {role}
                </Tip>
            </div>

            {/* secțiunile */}
            <nav aria-label={t.rail.dashboard} className="flex flex-col gap-2">
                {SECTIONS.map(s => {
                    const cls = `${item} outline-none ${s.active ? "border border-paper/25 bg-paper/10 text-paper" : s.to ? "text-paper/60 hover:bg-paper/5 hover:text-paper focus-visible:text-paper" : "text-paper/40 hover:bg-paper/5 hover:text-paper/70 focus-visible:text-paper/70"}`;
                    const body = (
                        <>
                            {ICONS[s.key]}
                            <Tip>{s.active || s.to ? s.label : `${s.label} · ${t.rail.soon}`}</Tip>
                        </>
                    );
                    return s.to ? (
                        <Link key={s.key} to={s.to} aria-label={s.label} aria-current={s.active ? "page" : undefined} className={cls}>
                            {body}
                        </Link>
                    ) : (
                        <span key={s.key} tabIndex={0} aria-label={`${s.label} (${t.rail.soon})`} aria-current={s.active ? "page" : undefined} aria-disabled={!s.active} className={cls}>
                            {body}
                        </span>
                    );
                })}
            </nav>

            {/* deconectare */}
            <button type="button" onClick={onSignOut} aria-label={t.rail.signOut} className={`${item} text-red-400 outline-none hover:bg-red-500/15 hover:text-red-300 focus-visible:bg-red-500/15`}>
                {ICONS.logout}
                <Tip>{t.rail.signOut}</Tip>
            </button>
        </aside>
    );
}
