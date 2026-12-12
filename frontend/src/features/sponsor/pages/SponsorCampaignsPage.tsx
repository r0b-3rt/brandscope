import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Card from "@/shared/components/Card";
import ContractModal from "@/features/campaigns/contract/ContractModal";
import { contractNumber } from "@/features/campaigns/contract/ContractView";
import CampaignFormModal from "@/features/sponsor/components/CampaignFormModal";
import SponsorShell from "@/shared/layout/SponsorShell";
import { errorMessage } from "@/shared/lib/api";
import { daysUntil, formatDayLong, formatMoney } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import { CAMPAIGN_STATUS_LABEL, INVITATION_LABEL, cancelCampaign, getSponsorCampaigns, publishCampaign } from "@/features/sponsor/sponsor";
import type { CampaignStatus, InvitationStatus, SponsorCampaign } from "@/features/sponsor/sponsor";

const FILTERS: { label: string; status: CampaignStatus | null }[] = [
    { label: "Toate", status: null },
    { label: "Active", status: "ACTIVE" },
    { label: "Ciorne", status: "DRAFT" },
    { label: "Încheiate", status: "COMPLETED" },
    { label: "Anulate", status: "CANCELLED" },
];

const STATUS_STYLE: Record<CampaignStatus, string> = {
    ACTIVE: "bg-accent text-midnight",
    DRAFT: "border border-dashed border-paper/40 text-paper",
    COMPLETED: "bg-paper/10 text-paper/70",
    CANCELLED: "bg-red-500/15 text-red-300",
};

const INVITATION_STYLE: Record<InvitationStatus, string> = {
    ACCEPTED: "bg-accent/15 text-accent",
    INVITED: "bg-paper/10 text-paper",
    DRAFT: "bg-paper/5 text-paper/50",
    DECLINED: "bg-red-500/15 text-red-300",
    EXPIRED: "bg-paper/5 text-paper/40",
    REVOKED: "bg-paper/5 text-paper/40",
};

function period(c: SponsorCampaign) {
    if (!c.startsAt && !c.endsAt) return "Perioada se stabilește la publicare";
    return `${c.startsAt ? formatDayLong(c.startsAt) : "La publicare"} – ${c.endsAt ? formatDayLong(c.endsAt) : "ultimul termen"}`;
}

function CampaignCard({ c, busy, onPublish, onCancel, onContract }: { c: SponsorCampaign; busy: boolean; onPublish: () => void; onCancel: () => void; onContract: () => void }) {
    const actions = c.permissions.actions;
    const left = c.endsAt ? daysUntil(c.endsAt) : null;
    return (
        <Card className="flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-lg font-bold">
                            {c.status === "DRAFT" ? c.title : <Link to={`/cont/campanii/${c.id}`} className="hover:underline">{c.title}</Link>}
                        </h3>
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_STYLE[c.status]}`}>{CAMPAIGN_STATUS_LABEL[c.status]}</span>
                    </div>
                    <p className="mt-1 text-sm text-paper/60">
                        {c.product}
                        {c.festivalName ? ` · ${c.festivalName}` : ""}
                    </p>
                </div>
                <div className="text-right">
                    <p className="font-heading text-2xl font-extrabold tracking-tight">{formatMoney(c.budget)}</p>
                    <p className="text-xs text-paper/50">rămas {formatMoney(c.summary.remainingBudget)}</p>
                </div>
            </div>

            <div className="grid gap-3 text-sm sm:grid-cols-3">
                <div className="rounded-2xl bg-paper/5 px-4 py-3">
                    <p className="text-xs text-paper/50">Perioada</p>
                    <p className="mt-0.5 font-medium">{period(c)}</p>
                </div>
                <div className="rounded-2xl bg-paper/5 px-4 py-3">
                    <p className="text-xs text-paper/50">Cod de reducere</p>
                    <p className="mt-0.5 font-medium">{c.discountCode ?? "Fără cod"}</p>
                </div>
                <div className="rounded-2xl bg-paper/5 px-4 py-3">
                    <p className="text-xs text-paper/50">{c.status === "ACTIVE" && left !== null ? "Se încheie" : "Cerințe în brief"}</p>
                    <p className="mt-0.5 font-medium">
                        {c.status === "ACTIVE" && left !== null
                            ? left < 0
                                ? "Termen depășit"
                                : left === 0
                                  ? "Azi"
                                  : `În ${left} ${left === 1 ? "zi" : "zile"}`
                            : `${c.requirements.length} ${c.requirements.length === 1 ? "cerință" : "cerințe"}`}
                    </p>
                </div>
            </div>

            <div className="flex flex-col gap-2">
                <p className="text-xs font-medium uppercase tracking-widest text-paper/50">Influenceri</p>
                <ul className="flex flex-col divide-y divide-paper/10">
                    {c.deliverables.map(d => (
                        <li key={d.creatorId} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">{d.creatorName ?? "Influencer"}</p>
                                <p className="truncate text-xs text-paper/50">
                                    {d.slots.map(s => `${s.count} × ${PLATFORM_LABEL[s.platform]}`).join(", ")} · până pe {formatDayLong(d.deadline)}
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="text-sm tabular-nums text-paper/70">{formatMoney(d.fee)}</span>
                                <span className={`rounded-full px-3 py-1 text-xs font-medium ${INVITATION_STYLE[d.status]}`} title={d.declineReason ?? undefined}>
                                    {INVITATION_LABEL[d.status]}
                                </span>
                            </div>
                        </li>
                    ))}
                </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-paper/10 pt-4">
                <button type="button" onClick={onContract} className="h-10 rounded-full border border-paper/20 px-4 text-sm font-medium transition-colors hover:border-accent">
                    {c.publishedAt ? `Vezi contractul ${contractNumber(c.id)}` : "Previzualizează contractul"}
                </button>
                <div className="flex flex-wrap justify-end gap-2">
                    {c.status !== "DRAFT" && (
                        <Link to={`/cont/campanii/${c.id}`} className="inline-flex h-10 items-center rounded-full bg-paper px-4 text-sm font-semibold text-midnight transition-opacity hover:opacity-90">
                            Deschide campania →
                        </Link>
                    )}
                    {actions.includes("CANCEL") && (
                        <button type="button" disabled={busy} onClick={onCancel} className="h-10 rounded-full border border-paper/20 px-4 text-sm font-medium text-paper/70 transition-colors hover:border-red-300 hover:text-red-300 disabled:opacity-50">
                            Anulează campania
                        </button>
                    )}
                    {actions.includes("PUBLISH") && (
                        <button type="button" disabled={busy} onClick={onPublish} className="h-10 rounded-full bg-accent px-4 text-sm font-semibold text-midnight transition-opacity hover:opacity-90 disabled:opacity-50">
                            Publică și trimite invitațiile
                        </button>
                    )}
                </div>
            </div>
        </Card>
    );
}

// Tab-ul „Campanii” al brandului: ofertele deja făcute și, jos, butonul care deschide formularul de ofertă nouă.
export default function SponsorCampaignsPage() {
    const [params, setParams] = useSearchParams();
    const [campaigns, setCampaigns] = useState<SponsorCampaign[] | null>(null);
    const [error, setError] = useState("");
    const [filter, setFilter] = useState<CampaignStatus | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [notice, setNotice] = useState("");
    const [contract, setContract] = useState<SponsorCampaign | null>(null);
    const creating = params.get("oferta") === "noua";

    const load = useCallback(async () => {
        setError("");
        try {
            setCampaigns(await getSponsorCampaigns());
        } catch (e) {
            setError(errorMessage(e));
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);

    const openForm = () => setParams({ oferta: "noua" });
    const closeForm = useCallback(() => setParams({}), [setParams]);

    const run = async (id: string, action: () => Promise<SponsorCampaign>, message: string) => {
        setBusy(id);
        setNotice("");
        try {
            const updated = await action();
            setCampaigns(prev => prev?.map(c => (c.id === id ? updated : c)) ?? null);
            setNotice(message);
        } catch (e) {
            setNotice(errorMessage(e));
        } finally {
            setBusy(null);
        }
    };

    const visible = campaigns?.filter(c => !filter || c.status === filter) ?? [];
    const count = (status: CampaignStatus | null) => campaigns?.filter(c => !status || c.status === status).length ?? 0;

    return (
        <SponsorShell title="Campanii" subtitle="Ofertele tale de campanie și răspunsurile influencerilor.">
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

            <div className="flex flex-wrap gap-2">
                {FILTERS.map(f => (
                    <button
                        key={f.label}
                        type="button"
                        onClick={() => setFilter(f.status)}
                        className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${filter === f.status ? "bg-paper text-midnight" : "border border-paper/20 text-paper/70 hover:text-paper"}`}
                    >
                        {f.label} <span className="opacity-60">{count(f.status)}</span>
                    </button>
                ))}
            </div>

            {notice && <p className="rounded-2xl bg-paper/5 px-4 py-3 text-sm">{notice}</p>}

            {!campaigns && !error && (
                <div className="flex flex-col gap-4" aria-busy="true">
                    {[0, 1].map(i => (
                        <div key={i} className="h-64 animate-pulse rounded-3xl border border-paper/10 bg-paper/[0.04]" />
                    ))}
                </div>
            )}

            {campaigns && (
                <div className="fade-in flex flex-col gap-4">
                    {visible.length === 0 ? (
                        <p className="rounded-3xl border border-dashed border-paper/15 p-8 text-center text-sm text-paper/50">
                            {campaigns.length === 0 ? "Încă nu ai nicio campanie. Fă prima ofertă de mai jos." : "Nicio campanie în această categorie."}
                        </p>
                    ) : (
                        visible.map(c => (
                            <CampaignCard
                                key={c.id}
                                c={c}
                                busy={busy === c.id}
                                onContract={() => setContract(c)}
                                onPublish={() => void run(c.id, () => publishCampaign(c.id), `„${c.title}” a fost publicată. Influencerii au primit invitația pe email.`)}
                                onCancel={() => {
                                    if (window.confirm(`Anulezi campania „${c.title}”? Invitațiile fără răspuns vor fi retrase.`)) {
                                        void run(c.id, () => cancelCampaign(c.id), `„${c.title}” a fost anulată.`);
                                    }
                                }}
                            />
                        ))
                    )}

                    {/* butonul de jos: deschide formularul de ofertă nouă */}
                    <button
                        type="button"
                        onClick={openForm}
                        className="group flex w-full flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-paper/25 p-8 text-paper/70 transition-colors hover:border-accent hover:text-paper"
                    >
                        <span className="grid size-12 place-items-center rounded-full bg-accent text-2xl font-semibold text-midnight transition-transform group-hover:scale-110">+</span>
                        <span className="text-base font-semibold">Ofertă nouă de campanie</span>
                        <span className="text-xs text-paper/50">Alegi influencerii, bugetul și ce trebuie să apară în clip</span>
                    </button>
                </div>
            )}

            {contract && (
                <ContractModal
                    campaign={contract}
                    viewer="BRAND"
                    onClose={() => setContract(null)}
                    top={
                        <>
                            {contract.publishedAt ? "Contract trimis" : "Ciornă, încă netrimisă"} · <span className="text-paper">{contract.title}</span>
                        </>
                    }
                />
            )}

            {creating && (
                <CampaignFormModal
                    onClose={closeForm}
                    onCreated={c => {
                        setCampaigns(prev => [c, ...(prev ?? [])]);
                        setFilter(null);
                        setNotice(c.status === "DRAFT" ? `„${c.title}” a fost salvată ca ciornă.` : `„${c.title}” a fost publicată. Influencerii au primit invitația pe email.`);
                        closeForm();
                    }}
                />
            )}
        </SponsorShell>
    );
}
