import type { ReactNode } from "react";
import { Link } from "react-router-dom";

// Chenarul lung din partea de sus a paginilor din interiorul unei campanii (campanie, raport, colaborare):
// săgeata de întoarcere, titlul cu subtitlul și, în dreapta, acțiunile paginii. Înlocuiește antetul vechi.
export default function PageBar({ back, backLabel, title, subtitle, actions }: { back: string; backLabel: string; title: string; subtitle?: string; actions?: ReactNode }) {
    return (
        <div className="flex min-h-[66px] items-center justify-between gap-4 rounded-3xl border border-paper/15 px-3 py-2">
            <div className="flex min-w-0 items-center gap-3">
                <Link
                    to={back}
                    aria-label={backLabel}
                    title={backLabel}
                    className="grid size-11 shrink-0 place-items-center rounded-2xl border border-paper/25 bg-paper/10 text-lg transition-colors hover:bg-paper/15"
                >
                    ←
                </Link>
                <div className="min-w-0">
                    <h1 className="truncate font-heading text-lg font-extrabold leading-tight tracking-tight">{title}</h1>
                    {subtitle && <p className="truncate text-xs text-paper/60">{subtitle}</p>}
                </div>
            </div>
            {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
    );
}
