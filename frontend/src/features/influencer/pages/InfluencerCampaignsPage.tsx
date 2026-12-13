import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { ReactNode } from "react";
import ContractModal from "@/features/campaigns/contract/ContractModal";
import { contractNumber } from "@/features/campaigns/contract/ContractView";
import Card from "@/shared/components/Card";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import FilterBar from "@/shared/components/FilterBar";
import SponsorShell from "@/shared/layout/SponsorShell";
import { errorMessage } from "@/shared/lib/api";
import { useAuth } from "@/features/auth/AuthContext";
import { daysUntil, formatDayLong, formatMoney, formatNumber } from "@/shared/lib/format";
import { PLATFORM_LABEL, acceptInvitation, declineInvitation, getCampaignDetails } from "@/features/influencer/influencer";
import type { CampaignDetail, SponsorDeliverable } from "@/features/sponsor/sponsor";

// Tab-ul „Campanii” al influencerului: invitațiile primite de la branduri (care se citesc și se semnează ca un contract),
// campaniile în lucru și istoricul. Datele sunt aceleași pe care le vede brandul, din partea lui de „Campanii”.

type Group = "invitations" | "working" | "closed" | "declined";

const groups = (): { id: Group; label: string }[] => [
    { id: "invitations", label: tr("Invitații noi", "New invitations") },
    { id: "working", label: tr("În lucru", "In progress") },
    { id: "closed", label: tr("Încheiate", "Completed") },
    { id: "declined", label: tr("Refuzate și expirate", "Declined and expired") },
];

const mine = (c: CampaignDetail) => c.deliverables[0] as SponsorDeliverable;

function groupOf(c: CampaignDetail): Group {
    const d = mine(c);
    if (d.status === "INVITED") return c.status === "ACTIVE" ? "invitations" : "declined";
    if (d.status === "ACCEPTED") return c.status === "ACTIVE" && !d.completedAt ? "working" : "closed";
    return "declined";
}

function progress(d: SponsorDeliverable) {
    const planned = d.slots.reduce((t, s) => t + s.count, 0);
    const posted = d.slots.reduce((t, s) => t + s.videos.filter(v => v.status === "POSTED").length, 0);
    return { planned, posted };
}

// „răspunde în 2 zile” / „răspunde în 5 ore”
function timeLeft(iso: string | null) {
    if (!iso) return null;
    const hours = Math.floor((new Date(iso).getTime() - Date.now()) / 3_600_000);
    if (hours < 0) return tr("expirată", "expired");
    if (hours < 24) return tr(`${Math.max(hours, 1)} ${hours === 1 ? "oră" : "ore"}`, `${Math.max(hours, 1)} ${hours === 1 ? "hour" : "hours"}`);
    const days = Math.floor(hours / 24);
    return tr(`${days} ${days === 1 ? "zi" : "zile"}`, `${days} ${days === 1 ? "day" : "days"}`);
}

const statusChip = (): Record<string, { label: string; cls: string }> => ({
    INVITED: { label: tr("Invitație nouă", "New invitation"), cls: "bg-accent text-midnight" },
    ACCEPTED: { label: tr("Semnat", "Signed"), cls: "bg-accent/15 text-accent" },
    DECLINED: { label: tr("Ai refuzat", "You declined"), cls: "bg-red-500/15 text-red-300" },
    EXPIRED: { label: tr("Expirată", "Expired"), cls: "bg-paper/10 text-paper/50" },
    REVOKED: { label: tr("Retrasă de brand", "Withdrawn by the brand"), cls: "bg-paper/10 text-paper/50" },
});

function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="rounded-2xl bg-paper/5 px-4 py-3">
            <p className="text-xs text-paper/50">{label}</p>
            <p className="mt-0.5 text-sm font-medium">{children}</p>
        </div>
    );
}

function CampaignCard({ c, onOpen }: { c: CampaignDetail; onOpen: () => void }) {
    useI18n();
    const STATUS_CHIP = statusChip();
    const d = mine(c);
    const group = groupOf(c);
    const { planned, posted } = progress(d);
    const left = daysUntil(d.deadline);
    const chip = c.status === "CANCELLED" ? { label: tr("Campanie anulată", "Campaign cancelled"), cls: "bg-red-500/15 text-red-300" } : STATUS_CHIP[d.status] ?? STATUS_CHIP.EXPIRED;

    return (
        <Card className={`flex flex-col gap-5 ${group === "invitations" ? "border-accent/60!" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-widest text-paper/50">{c.brandName}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold">{c.title}</h3>
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${chip.cls}`}>{chip.label}</span>
                    </div>
                    <p className="mt-1 text-sm text-paper/60">
                        {c.product}
                        {c.festivalName ? ` · ${c.festivalName}` : ""}
                    </p>
                </div>
                <div className="text-right">
                    <p className="font-heading text-2xl font-extrabold tracking-tight">{formatMoney(d.fee)}</p>
                    <p className="text-xs text-paper/50">{tr("onorariul tău", "your fee")}</p>
                </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
                <Fact label={tr("Ce livrezi", "What you deliver")}>{d.slots.map(s => `${s.count} × ${PLATFORM_LABEL[s.platform]}`).join(", ")}</Fact>
                {group === "invitations" ? (
                    <>
                        <Fact label={tr("Termen pentru clipuri", "Deadline for the clips")}>{formatDayLong(d.deadline)}</Fact>
                        <Fact label={tr("Răspunde în", "Reply within")}>{timeLeft(d.expiresAt) ?? "–"}</Fact>
                    </>
                ) : group === "working" ? (
                    <>
                        <Fact label={tr("Postate", "Posted")}>
                            {posted} {tr("din", "of")} {planned}
                        </Fact>
                        <Fact label={tr("Termen", "Deadline")}>{left < 0 ? tr("Depășit", "Overdue") : left === 0 ? tr("Azi", "Today") : `${tr(`În ${left} ${left === 1 ? "zi" : "zile"}`, `In ${left} ${left === 1 ? "day" : "days"}`)} · ${formatDayLong(d.deadline)}`}</Fact>
                    </>
                ) : (
                    <>
                        <Fact label={tr("Termen", "Deadline")}>{formatDayLong(d.deadline)}</Fact>
                        <Fact label={d.status === "DECLINED" ? tr("Motivul tău", "Your reason") : tr("Postate", "Posted")}>{d.status === "DECLINED" ? (d.declineReason ?? tr("Fără motiv", "No reason")) : `${posted} ${tr("din", "of")} ${planned}`}</Fact>
                    </>
                )}
            </div>

            {group === "working" && (
                <div className="flex flex-col gap-2">
                    <div className="h-2 overflow-hidden rounded-full bg-paper/10">
                        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${planned ? (posted / planned) * 100 : 0}%` }} />
                    </div>
                    <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-paper/60">
                        {c.discountCode && (
                            <span>
                                {tr("Cod de reducere", "Discount code")}: <strong className="text-paper">{c.discountCode}</strong>
                            </span>
                        )}
                        {d.trackingLink && (
                            <span>
                                {tr("Linkul tău", "Your link")}: <strong className="text-paper">{d.trackingLink.path}</strong> · {formatNumber(d.trackingLink.clicks)} {tr("click-uri", "clicks")}
                            </span>
                        )}
                        <span>
                            {tr(`${c.requirements.length} ${c.requirements.length === 1 ? "cerință verificată" : "cerințe verificate"} de AI în fiecare clip`, `${c.requirements.length} ${c.requirements.length === 1 ? "requirement" : "requirements"} checked by AI in every clip`)}
                        </span>
                    </div>
                </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-paper/10 pt-4">
                <p className="text-xs text-paper/40">{c.publishedAt ? `${tr("Contract", "Contract")} ${contractNumber(c.id)}` : ""}</p>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={onOpen}
                        className={
                            group === "invitations"
                                ? "h-10 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90"
                                : "h-10 rounded-full border border-paper/20 px-5 text-sm font-medium transition-colors hover:border-accent"
                        }
                    >
                        {group === "invitations" ? tr("Citește și semnează contractul", "Read and sign the contract") : tr("Vezi contractul", "View the contract")}
                    </button>
                    {d.status === "ACCEPTED" && (
                        <Link to={`/cont/campanii/${c.id}`} className="inline-flex h-10 items-center rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90">
                            {group === "working" ? `${tr("Urcă clipurile", "Upload the clips")} →` : `${tr("Deschide campania", "Open campaign")} →`}
                        </Link>
                    )}
                </div>
            </div>
        </Card>
    );
}

export default function InfluencerCampaignsPage() {
    useI18n();
    const { user } = useAuth();
    const [campaigns, setCampaigns] = useState<CampaignDetail[] | null>(null);
    const [error, setError] = useState("");
    const [group, setGroup] = useState<Group | null>(null);
    const [open, setOpen] = useState<CampaignDetail | null>(null);
    const [declining, setDeclining] = useState(false);
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState("");
    const [notice, setNotice] = useState("");

    const load = useCallback(async () => {
        setError("");
        try {
            setCampaigns(await getCampaignDetails());
        } catch (e) {
            setError(errorMessage(e));
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);

    const counts = (g: Group) => campaigns?.filter(c => groupOf(c) === g).length ?? 0;
    // la prima încărcare: dacă ai invitații, le arătăm pe ele; altfel campaniile în lucru
    const active = group ?? (counts("invitations") > 0 ? "invitations" : "working");
    const visible = campaigns?.filter(c => groupOf(c) === active) ?? [];

    const openContract = (c: CampaignDetail) => {
        setOpen(c);
        setDeclining(false);
        setReason("");
        setActionError("");
    };
    const close = useCallback(() => setOpen(null), []);

    const respond = async (accept: boolean) => {
        if (!open) return;
        setBusy(true);
        setActionError("");
        try {
            const updated = accept ? await acceptInvitation(open.id) : await declineInvitation(open.id, reason.trim() || undefined);
            setCampaigns(prev => prev?.map(c => (c.id === updated.id ? updated : c)) ?? null);
            setOpen(updated);
            setDeclining(false);
            setNotice(accept ? tr(`Ai semnat contractul „${updated.title}”. Poți începe să urci clipuri.`, `You signed the contract “${updated.title}”. You can start uploading clips.`) : tr(`Ai refuzat „${updated.title}”. ${updated.brandName} a fost anunțat.`, `You declined “${updated.title}”. ${updated.brandName} has been notified.`));
            if (accept) setGroup("working");
        } catch (e) {
            setActionError(errorMessage(e));
            void load();
        } finally {
            setBusy(false);
        }
    };

    const openMine = open ? mine(open) : null;
    const canRespond = openMine?.actions.includes("ACCEPT");

    // până sosesc datele, tot ecranul e schelet (și bara din stânga), ca totul să apară deodată
    if (!campaigns && !error) return <FullDashboardSkeleton variant="campaigns" />;

    return (
        <SponsorShell
            hideHeader
            fit
            title={tr("Campanii", "Campaigns")}
            subtitle={tr("Ofertele primite de la branduri și campaniile tale.", "The offers you received from brands and your campaigns.")}
            roleLabel="Influencer"
            toolbar={
                <FilterBar
                    items={groups().map(g => ({ key: g.id, label: g.label, count: counts(g.id), highlight: g.id === "invitations" && counts(g.id) > 0 }))}
                    active={active}
                    onChange={setGroup}
                />
            }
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
                            {active === "invitations"
                                ? tr(`Nu ai invitații noi. Când un brand îți trimite o ofertă, o găsești aici și primești un email pe ${user!.user.email}.`, `You have no new invitations. When a brand sends you an offer, you will find it here and get an email at ${user!.user.email}.`)
                                : tr("Nicio campanie aici.", "No campaign here.")}
                        </p>
                    ) : (
                        visible.map(c => <CampaignCard key={c.id} c={c} onOpen={() => openContract(c)} />)
                    )}
                </div>
            )}

            {open && openMine && (
                <ContractModal
                    campaign={open}
                    viewer="CREATOR"
                    onClose={close}
                    top={
                        <>
                            {tr("Contract cu", "Contract with")} <span className="text-paper">{open.brandName}</span>
                            {canRespond && openMine.expiresAt ? ` · ${tr("răspunde în", "reply within")} ${timeLeft(openMine.expiresAt)}` : ""}
                        </>
                    }
                    actions={
                        canRespond ? (
                            declining ? (
                                <div className="flex w-full flex-wrap items-center gap-3">
                                    <input
                                        autoFocus
                                        value={reason}
                                        onChange={e => setReason(e.target.value)}
                                        maxLength={500}
                                        aria-label={tr("Motivul refuzului", "Reason for declining")}
                                        placeholder={tr("Motivul refuzului (opțional, îl vede brandul)", "Reason for declining (optional, the brand sees it)")}
                                        className="h-11 min-w-0 flex-1 rounded-full border border-paper/20 bg-paper/5 px-4 text-sm outline-none focus:border-accent"
                                    />
                                    <button type="button" onClick={() => setDeclining(false)} className="h-11 rounded-full px-4 text-sm text-paper/60 hover:text-paper">
                                        {tr("Înapoi", "Back")}
                                    </button>
                                    <button type="button" disabled={busy} onClick={() => void respond(false)} className="h-11 rounded-full bg-red-500/90 px-5 text-sm font-semibold text-paper disabled:opacity-50">
                                        {busy ? tr("Se trimite…", "Sending…") : tr("Confirmă refuzul", "Confirm decline")}
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <p role="alert" className="text-sm text-red-300">
                                        {actionError || <span className="text-paper/60">{tr("Semnând, accepți termenii de mai sus. După acceptare nu se mai modifică.", "By signing, you accept the terms above. After acceptance they can no longer be changed.")}</span>}
                                    </p>
                                    <div className="flex flex-wrap gap-3">
                                        <button type="button" disabled={busy} onClick={() => setDeclining(true)} className="h-11 rounded-full border border-paper/20 px-5 text-sm font-medium transition-colors hover:border-red-300 hover:text-red-300 disabled:opacity-50">
                                            {tr("Refuză", "Decline")}
                                        </button>
                                        <button type="button" disabled={busy} onClick={() => void respond(true)} className="h-11 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90 disabled:opacity-50">
                                            {busy ? tr("Se semnează…", "Signing…") : tr("Semnează și acceptă", "Sign and accept")}
                                        </button>
                                    </div>
                                </>
                            )
                        ) : undefined
                    }
                />
            )}
        </SponsorShell>
    );
}
