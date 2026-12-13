import { tr } from "@/shared/i18n/tr";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Card from "@/shared/components/Card";
import ContractModal from "@/features/campaigns/contract/ContractModal";
import { contractNumber } from "@/features/campaigns/contract/ContractView";
import CampaignFormModal from "@/features/sponsor/components/CampaignFormModal";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import FilterBar from "@/shared/components/FilterBar";
import SponsorShell from "@/shared/layout/SponsorShell";
import { errorMessage } from "@/shared/lib/api";
import { daysUntil, formatDayLong, formatMoney } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import { CAMPAIGN_STATUS_LABEL, INVITATION_LABEL, cancelCampaign, getSponsorCampaigns, publishCampaign } from "@/features/sponsor/sponsor";
import type { CampaignStatus, InvitationStatus, SponsorCampaign } from "@/features/sponsor/sponsor";

const filters = (): { label: string; status: CampaignStatus | null }[] => [
    { label: tr("Toate", "All"), status: null },
    { label: tr("Active", "Active"), status: "ACTIVE" },
    { label: tr("Ciorne", "Drafts"), status: "DRAFT" },
    { label: tr("Încheiate", "Completed"), status: "COMPLETED" },
    { label: tr("Anulate", "Cancelled"), status: "CANCELLED" },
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
    if (!c.startsAt && !c.endsAt) return tr("Perioada se stabilește la publicare", "The period is set when published");
    return `${c.startsAt ? formatDayLong(c.startsAt) : tr("La publicare", "On publish")} – ${c.endsAt ? formatDayLong(c.endsAt) : tr("ultimul termen", "last deadline")}`;
}

function CampaignCard({ c, busy, onPublish, onCancel, onContract }: { c: SponsorCampaign; busy: boolean; onPublish: () => void; onCancel: () => void; onContract: () => void }) {
    useI18n();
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
                    <p className="text-xs text-paper/50">{tr("rămas", "left")} {formatMoney(c.summary.remainingBudget)}</p>
                </div>
            </div>

            <div className="grid gap-3 text-sm sm:grid-cols-3">
                <div className="rounded-2xl bg-paper/5 px-4 py-3">
                    <p className="text-xs text-paper/50">{tr("Perioada", "Period")}</p>
                    <p className="mt-0.5 font-medium">{period(c)}</p>
                </div>
                <div className="rounded-2xl bg-paper/5 px-4 py-3">
                    <p className="text-xs text-paper/50">{tr("Cod de reducere", "Discount code")}</p>
                    <p className="mt-0.5 font-medium">{c.discountCode ?? tr("Fără cod", "No code")}</p>
                </div>
                <div className="rounded-2xl bg-paper/5 px-4 py-3">
                    <p className="text-xs text-paper/50">{c.status === "ACTIVE" && left !== null ? tr("Se încheie", "Ends") : tr("Cerințe în brief", "Brief requirements")}</p>
                    <p className="mt-0.5 font-medium">
                        {c.status === "ACTIVE" && left !== null
                            ? left < 0
                                ? tr("Termen depășit", "Overdue")
                                : left === 0
                                  ? tr("Azi", "Today")
                                  : tr(`În ${left} ${left === 1 ? "zi" : "zile"}`, `In ${left} ${left === 1 ? "day" : "days"}`)
                            : tr(`${c.requirements.length} ${c.requirements.length === 1 ? "cerință" : "cerințe"}`, `${c.requirements.length} ${c.requirements.length === 1 ? "requirement" : "requirements"}`)}
                    </p>
                </div>
            </div>

            <div className="flex flex-col gap-2">
                <p className="text-xs font-medium uppercase tracking-widest text-paper/50">{tr("Influenceri", "Influencers")}</p>
                <ul className="flex flex-col divide-y divide-paper/10">
                    {c.deliverables.map(d => (
                        <li key={d.creatorId} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">{d.creatorName ?? tr("Influencer", "Influencer")}</p>
                                <p className="truncate text-xs text-paper/50">
                                    {d.slots.map(s => `${s.count} × ${PLATFORM_LABEL[s.platform]}`).join(", ")} · {tr("până pe", "by")} {formatDayLong(d.deadline)}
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
                    {c.publishedAt ? tr(`Vezi contractul ${contractNumber(c.id)}`, `View contract ${contractNumber(c.id)}`) : tr("Previzualizează contractul", "Preview the contract")}
                </button>
                <div className="flex flex-wrap justify-end gap-2">
                    {c.status !== "DRAFT" && (
                        <Link to={`/cont/campanii/${c.id}`} className="inline-flex h-10 items-center rounded-full bg-paper px-4 text-sm font-semibold text-midnight transition-opacity hover:opacity-90">
                            {tr("Deschide campania", "Open campaign")} →
                        </Link>
                    )}
                    {actions.includes("CANCEL") && (
                        <button type="button" disabled={busy} onClick={onCancel} className="h-10 rounded-full border border-paper/20 px-4 text-sm font-medium text-paper/70 transition-colors hover:border-red-300 hover:text-red-300 disabled:opacity-50">
                            {tr("Anulează campania", "Cancel campaign")}
                        </button>
                    )}
                    {actions.includes("PUBLISH") && (
                        <button type="button" disabled={busy} onClick={onPublish} className="h-10 rounded-full bg-accent px-4 text-sm font-semibold text-midnight transition-opacity hover:opacity-90 disabled:opacity-50">
                            {tr("Publică și trimite invitațiile", "Publish and send invitations")}
                        </button>
                    )}
                </div>
            </div>
        </Card>
    );
}

// Tab-ul „Campanii” al brandului: ofertele deja făcute și, jos, butonul care deschide formularul de ofertă nouă.
export default function SponsorCampaignsPage() {
    useI18n();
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

    // până sosesc datele, tot ecranul e schelet (și bara din stânga), ca totul să apară deodată
    if (!campaigns && !error) return <FullDashboardSkeleton variant="campaigns" />;

    return (
        <SponsorShell
            hideHeader
            fit
            title={tr("Campanii", "Campaigns")}
            subtitle={tr("Ofertele tale de campanie și răspunsurile influencerilor.", "Your campaign offers and the influencers' replies.")}
            toolbar={<FilterBar items={filters().map(f => ({ key: f.status, label: f.label, count: count(f.status) }))} active={filter} onChange={setFilter} />}
        >
            {error && (
                <Card className="flex items-center justify-between gap-4">
                    <p role="alert" className="text-sm text-red-300">
                        {error}
                    </p>
                    <button type="button" onClick={() => void load()} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-midnight">
                        {tr("Încearcă din nou", "Try again")}
                    </button>
                </Card>
            )}

            {notice && <p className="rounded-2xl bg-paper/5 px-4 py-3 text-sm">{notice}</p>}

            {campaigns && (
                <div className="fade-in flex flex-col gap-4">
                    {visible.length === 0 ? (
                        <p className="rounded-3xl border border-dashed border-paper/15 p-8 text-center text-sm text-paper/50">
                            {campaigns.length === 0 ? tr("Încă nu ai nicio campanie. Fă prima ofertă de mai jos.", "You have no campaign yet. Make your first offer below.") : tr("Nicio campanie în această categorie.", "No campaign in this category.")}
                        </p>
                    ) : (
                        visible.map(c => (
                            <CampaignCard
                                key={c.id}
                                c={c}
                                busy={busy === c.id}
                                onContract={() => setContract(c)}
                                onPublish={() => void run(c.id, () => publishCampaign(c.id), tr(`„${c.title}” a fost publicată. Influencerii au primit invitația pe email.`, `“${c.title}” was published. The influencers received the invitation by email.`))}
                                onCancel={() => {
                                    if (window.confirm(tr(`Anulezi campania „${c.title}”? Invitațiile fără răspuns vor fi retrase.`, `Cancel the campaign “${c.title}”? Invitations without a reply will be withdrawn.`))) {
                                        void run(c.id, () => cancelCampaign(c.id), tr(`„${c.title}” a fost anulată.`, `“${c.title}” was cancelled.`));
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
                        <span className="text-base font-semibold">{tr("Ofertă nouă de campanie", "New campaign offer")}</span>
                        <span className="text-xs text-paper/50">{tr("Alegi influencerii, bugetul și ce trebuie să apară în clip", "Choose the influencers, the budget and what must appear in the clip")}</span>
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
                            {contract.publishedAt ? tr("Contract trimis", "Contract sent") : tr("Ciornă, încă netrimisă", "Draft, not sent yet")} · <span className="text-paper">{contract.title}</span>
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
                        setNotice(c.status === "DRAFT" ? tr(`„${c.title}” a fost salvată ca ciornă.`, `“${c.title}” was saved as a draft.`) : tr(`„${c.title}” a fost publicată. Influencerii au primit invitația pe email.`, `“${c.title}” was published. The influencers received the invitation by email.`));
                        closeForm();
                    }}
                />
            )}
        </SponsorShell>
    );
}
