import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import ContractModal from "@/features/campaigns/contract/ContractModal";
import { contractNumber } from "@/features/campaigns/contract/ContractView";
import Card from "@/shared/components/Card";
import SponsorShell from "@/shared/layout/SponsorShell";
import SlotCard from "@/features/campaigns/components/SlotCard";
import { errorMessage } from "@/shared/lib/api";
import { useAuth } from "@/features/auth/AuthContext";
import { REQUIREMENT_LABEL } from "@/features/campaigns/contract/ContractParts";
import { daysUntil, formatDayLong, formatMoney, formatNumber } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import type { CampaignDetail, SponsorDeliverable } from "@/features/sponsor/sponsor";
import { collaborationPath, getBrandReports, getCampaign, getCreatorReports } from "@/features/campaigns/workspace";
import type { ReportSummary, Role } from "@/features/campaigns/workspace";

// Spațiul de lucru al unei campanii, același pentru brand și influencer: ce s-a convenit în contract (sus)
// și, pentru fiecare clip cerut, locul în care se urcă, se verifică, se aprobă, se postează și se raportează.

function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="rounded-2xl bg-paper/5 px-4 py-3">
            <p className="text-xs text-paper/50">{label}</p>
            <p className="mt-0.5 text-sm font-medium">{children}</p>
        </div>
    );
}

// Locurile din contract: pentru fiecare platformă, clipul 1…N, cu ultima versiune dacă există
function slotsOf(d: SponsorDeliverable) {
    return d.slots.flatMap(s =>
        Array.from({ length: s.count }, (_, i) => ({
            platform: s.platform,
            slotNumber: i + 1,
            videoId: s.videos.find(v => v.slotNumber === i + 1)?.id ?? null,
        })),
    );
}

export default function CampaignWorkspacePage() {
    const { id = "" } = useParams();
    const { user } = useAuth();
    const role: Role = user!.organization.type === "BRAND" ? "BRAND" : "CREATOR";
    const [campaign, setCampaign] = useState<CampaignDetail | null>(null);
    const [reports, setReports] = useState<ReportSummary[]>([]);
    const [error, setError] = useState("");
    const [contract, setContract] = useState(false);

    const load = useCallback(async () => {
        try {
            const [c, r] = await Promise.all([getCampaign(role, id), (role === "BRAND" ? getBrandReports(id) : getCreatorReports(id)).catch(() => [])]);
            setCampaign(c);
            setReports(r);
            setError("");
        } catch (e) {
            setError(errorMessage(e));
        }
    }, [id, role]);
    useEffect(() => {
        void load();
    }, [load]);

    // cât un raport cerut acum se generează, reîncărcăm din 4 în 4 secunde
    const generating = reports.some(r => ["PENDING", "GENERATING"].includes(r.status) && (!r.scheduledFor || new Date(r.scheduledFor) <= new Date()));
    useEffect(() => {
        if (!generating) return;
        const t = window.setTimeout(() => void load(), 4000);
        return () => window.clearTimeout(t);
    }, [generating, reports, load]);

    const working = campaign?.deliverables.filter(d => d.status === "ACCEPTED") ?? [];
    const mine = role === "CREATOR" ? campaign?.deliverables[0] : undefined;
    const left = campaign?.endsAt ? daysUntil(campaign.endsAt) : null;

    return (
        <SponsorShell
            title={campaign?.title ?? "Campanie"}
            subtitle={campaign ? `${role === "BRAND" ? "Campania ta" : `Cu ${campaign.brandName}`} · ${campaign.product}` : "Se încarcă…"}
            roleLabel={role === "BRAND" ? "Brand" : "Influencer"}
            actions={
                campaign && (
                    <button type="button" onClick={() => setContract(true)} className="inline-flex h-11 items-center gap-2 rounded-full border border-paper/20 px-5 text-sm font-medium transition-colors hover:border-accent">
                        📄 Contractul {campaign.publishedAt ? contractNumber(campaign.id) : ""}
                    </button>
                )
            }
        >
            <Link to="/cont/campanii" className="self-start text-sm text-paper/60 hover:text-paper">
                ← Toate campaniile
            </Link>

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

            {!campaign && !error && <div className="h-64 animate-pulse rounded-3xl border border-paper/10 bg-paper/[0.04]" />}

            {campaign && (
                <div className="fade-in flex flex-col gap-5">
                    {/* ce s-a convenit */}
                    <Card className="flex flex-col gap-4">
                        <p className="text-xs font-medium uppercase tracking-widest text-paper/50">Ce s-a convenit</p>
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            {role === "CREATOR" && mine ? (
                                <>
                                    <Fact label="Onorariul tău">{formatMoney(mine.fee)}</Fact>
                                    <Fact label="Ce livrezi">{mine.slots.map(s => `${s.count} × ${PLATFORM_LABEL[s.platform]}`).join(", ")}</Fact>
                                    <Fact label="Termen pentru clipuri">{formatDayLong(mine.deadline)}</Fact>
                                    <Fact label="Ținta de vizualizări">{formatNumber(mine.expectedViews)}</Fact>
                                </>
                            ) : (
                                <>
                                    <Fact label="Buget">{campaign.budget != null ? formatMoney(campaign.budget) : "–"}</Fact>
                                    <Fact label="Creatori care lucrează">
                                        {working.length} din {campaign.deliverables.length}
                                    </Fact>
                                    <Fact label="Perioada">
                                        {campaign.startsAt ? formatDayLong(campaign.startsAt) : "–"} – {campaign.endsAt ? formatDayLong(campaign.endsAt) : "–"}
                                    </Fact>
                                    <Fact label="Se încheie">{left === null ? "–" : left < 0 ? "S-a încheiat" : left === 0 ? "Azi" : `În ${left} ${left === 1 ? "zi" : "zile"}`}</Fact>
                                </>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-paper/70">
                            {campaign.discountCode && (
                                <span>
                                    Cod: <strong className="text-paper">{campaign.discountCode}</strong>
                                </span>
                            )}
                            {mine?.trackingLink && (
                                <span>
                                    Linkul tău: <strong className="text-paper">{mine.trackingLink.path}</strong> · {formatNumber(mine.trackingLink.clicks)} click-uri
                                </span>
                            )}
                            {campaign.festivalName && <span>Festival: {campaign.festivalName}</span>}
                        </div>
                        {campaign.requirements.length > 0 && (
                            <div className="flex flex-col gap-2">
                                <p className="text-sm font-semibold">În fiecare clip trebuie să apară:</p>
                                <ul className="flex flex-wrap gap-2">
                                    {campaign.requirements.map(r => (
                                        <li key={r.id} className="rounded-full bg-paper/5 px-3 py-1.5 text-sm">
                                            {r.text} <span className="text-paper/40">· {REQUIREMENT_LABEL[r.type]}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {campaign.description && <p className="border-l-2 border-paper/20 pl-3 text-sm italic text-paper/70">„{campaign.description}”</p>}
                    </Card>

                    {/* clipurile */}
                    {role === "CREATOR" && mine && mine.status !== "ACCEPTED" && (
                        <Card>
                            <p className="text-sm text-paper/70">
                                {mine.status === "INVITED" ? (
                                    <>
                                        Semnează mai întâi contractul din{" "}
                                        <Link to="/cont/campanii" className="font-semibold text-paper underline underline-offset-4">
                                            Invitații noi
                                        </Link>
                                        , apoi urci clipurile aici.
                                    </>
                                ) : (
                                    "Nu lucrezi în această campanie."
                                )}
                            </p>
                        </Card>
                    )}

                    {role === "CREATOR" && mine?.status === "ACCEPTED" && (
                        <section className="flex flex-col gap-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <h2 className="text-lg font-bold">Clipurile tale</h2>
                                <Link to={collaborationPath("CREATOR", campaign.id, mine.creatorId)} className="rounded-full border border-paper/20 px-4 py-2 text-sm font-medium hover:border-accent">
                                    Raportul colaborării →
                                </Link>
                            </div>
                            {slotsOf(mine).map(s => (
                                <SlotCard key={`${s.platform}-${s.slotNumber}`} role="CREATOR" campaign={campaign} {...s} reports={reports} onChanged={() => void load()} />
                            ))}
                        </section>
                    )}

                    {role === "BRAND" &&
                        (working.length === 0 ? (
                            <Card>
                                <p className="text-sm text-paper/70">Niciun creator nu a acceptat încă. Clipurile lor apar aici după ce semnează contractul.</p>
                            </Card>
                        ) : (
                            working.map(d => (
                                <section key={d.creatorId} className="flex flex-col gap-3">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <h2 className="text-lg font-bold">
                                            {d.creatorName} <span className="text-sm font-normal text-paper/50">· {formatMoney(d.fee)} · până pe {formatDayLong(d.deadline)}</span>
                                        </h2>
                                        <Link to={collaborationPath("BRAND", campaign.id, d.creatorId)} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-midnight hover:opacity-90">
                                            Raportul colaborării →
                                        </Link>
                                    </div>
                                    {slotsOf(d).map(s => (
                                        <SlotCard
                                            key={`${d.creatorId}-${s.platform}-${s.slotNumber}`}
                                            role="BRAND"
                                            campaign={campaign}
                                            {...s}
                                            creatorName={d.creatorName}
                                            reports={reports}
                                            onChanged={() => void load()}
                                        />
                                    ))}
                                </section>
                            ))
                        ))}
                </div>
            )}

            {contract && campaign && (
                <ContractModal
                    campaign={campaign}
                    viewer={role}
                    onClose={() => setContract(false)}
                    top={
                        <>
                            Contract <span className="text-paper">{campaign.publishedAt ? contractNumber(campaign.id) : "(ciornă)"}</span>
                        </>
                    }
                />
            )}
        </SponsorShell>
    );
}
