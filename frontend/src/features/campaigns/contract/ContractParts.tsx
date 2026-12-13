import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import type { ReactNode } from "react";
import { formatDayLong } from "@/shared/lib/format";

// Piesele comune ale contractului de campanie: foaia, antetul, articolele și semnăturile.
// Le folosesc atât oferta pe care o scrie brandul (CampaignFormModal), cât și contractul pe care îl citește
// și îl semnează influencerul (ContractView), ca ambele părți să vadă exact același document.

export const REQUIREMENT_LABEL: Record<string, string> = {
    get SPOKEN() { return tr("de spus în clip", "to say in the clip"); },
    get VISUAL() { return tr("de arătat în clip", "to show in the clip"); },
    get ON_SCREEN_TEXT() { return tr("text pe ecran", "on-screen text"); },
    get DISCOUNT_CODE() { return tr("cod de reducere", "discount code"); },
    get HASHTAG() { return tr("hashtag", "hashtag"); },
    get OTHER() { return tr("altceva", "other"); },
};

export function ContractSheet({ id, number, date, children }: { id: string; number?: string; date: Date | string; children: ReactNode }) {
    useI18n();
    return (
        <article
            role="dialog"
            aria-modal="true"
            aria-labelledby={id}
            className="mx-auto flex w-full max-w-3xl flex-col gap-8 rounded-sm bg-[#fbfaf5] px-6 py-10 font-contract text-midnight shadow-[0_30px_80px_rgba(0,0,0,0.55)] sm:px-14 sm:py-14"
        >
            <header className="flex flex-col items-center gap-3 border-b-2 border-double border-midnight/40 pb-8 text-center">
                <p className="font-sans text-xs font-semibold uppercase tracking-[0.35em] text-midnight/60">
                    BrandScope<span className="text-[#3fbf12]">.</span>
                </p>
                <h2 id={id} className="text-2xl font-bold uppercase tracking-[0.12em] sm:text-3xl">
                    {tr("Contract de colaborare", "Collaboration agreement")}
                </h2>
                <p className="text-sm italic text-midnight/70">{tr("pentru campania de promovare prin creatori de conținut", "for the promotion campaign through content creators")}</p>
                <p className="font-sans text-xs text-midnight/50">
                    {number ? `${tr("Nr.", "No.")} ${number}` : tr("Nr. se atribuie la trimitere", "No. assigned when sent")} · {tr("încheiat", "concluded")} {number ? tr("la", "on") : tr("azi,", "today,")} {formatDayLong(date)}
                </p>
            </header>
            {children}
        </article>
    );
}

export function Article({ n, title, children }: { n: number; title: string; children: ReactNode }) {
    useI18n();
    return (
        <section className="flex flex-col gap-3">
            <h3 className="font-contract text-sm font-bold uppercase tracking-[0.18em]">
                {tr("Art.", "Art.")} {n}. {title}
            </h3>
            <div className="flex flex-col gap-3 text-[0.95rem] leading-[2.1]">{children}</div>
        </section>
    );
}

export const Clause = ({ n, children }: { n: string; children: ReactNode }) => (
    <p>
        <span className="text-midnight/50">{n}</span> {children}
    </p>
);

export function AnnexTitle() {
    useI18n();
    return <h3 className="text-center font-contract text-sm font-bold uppercase tracking-[0.18em]">{tr("Anexa 1 · Creatori și livrabile", "Annex 1 · Creators and deliverables")}</h3>;
}

type Signature = { name: string; note: string; signed: boolean };

export function Signatures({ brand, creator }: { brand: Signature; creator: Signature }) {
    useI18n();
    return (
        <section className="grid gap-8 pt-4 sm:grid-cols-2">
            {[
                { role: tr("Brandul", "The Brand"), ...brand },
                { role: tr("Creatorul", "The Creator"), ...creator },
            ].map(s => (
                <div key={s.role} className="flex flex-col gap-2">
                    <p className="font-sans text-xs font-semibold uppercase tracking-widest text-midnight/50">{s.role}</p>
                    <p className={`border-b border-midnight/40 pb-1 text-2xl italic ${s.signed ? "" : "text-midnight/25"}`}>{s.name}</p>
                    <p className="font-sans text-xs text-midnight/50">{s.note}</p>
                </div>
            ))}
        </section>
    );
}

// Valoare completată în contract (în locul spațiului de completat din ofertă)
export const Filled = ({ children }: { children: ReactNode }) => <strong className="mx-0.5 border-b border-midnight/30 font-bold">{children}</strong>;
