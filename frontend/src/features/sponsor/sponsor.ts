import { tr } from "@/shared/i18n/tr";
import { api } from "@/shared/lib/api";
import type { Campaign as InfluencerCampaign, Dashboard as InfluencerDashboard, Platform } from "@/features/influencer/influencer";

// Contractul cu backend-ul: docs/api.md, secțiunea „Campanii”.
// Id-urile câmpurilor din formular sunt aceleași cu cheile din cereri și răspunsuri.

export type CampaignStatus = "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED";
export type InvitationStatus = "DRAFT" | "INVITED" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "REVOKED";
export type RequirementType = "SPOKEN" | "VISUAL" | "ON_SCREEN_TEXT" | "DISCOUNT_CODE" | "HASHTAG" | "OTHER";

export interface SponsorDashboard {
    campaigns: number;
    draftCampaigns: number;
    activeCampaigns: number;
    influencerCount: number;
    pendingInvitations: number;
    postedVideos: number;
    recentReports: { id: string; campaignId: string; milestone: string; score: number | null; createdAt: string; source: string | null }[];
}

export interface SponsorDeliverable {
    creatorId: string;
    slots: { platform: Platform; count: number; notStartedCount: number; videos: { id: string; slotNumber: number; version: number; status: string; state: string }[] }[];
    deadline: string;
    fee: number;
    expectedViews: number;
    creatorName: string | null;
    status: InvitationStatus;
    invitedAt: string | null;
    expiresAt: string | null;
    respondedAt: string | null;
    declineReason: string | null;
    completedAt: string | null;
    history: { type: string; at: string; by: "BRAND" | "CREATOR" | "SYSTEM"; reason: string | null; fee: number | null; deadline: string | null }[];
    trackingLink: { code: string; path: string; url?: string; clicks: number; discountCode: string | null } | null;
    actions: string[];
}

export interface SponsorCampaign {
    id: string;
    status: CampaignStatus;
    brandName: string | null;
    title: string;
    product: string;
    description: string | null;
    festivalId: string | null;
    festivalName: string | null;
    startsAt: string | null;
    endsAt: string | null;
    discountCode: string | null;
    targetUrl: string | null;
    budget: number;
    cpm: number;
    requirements: { id: string; type: RequirementType; text: string }[];
    deliverables: SponsorDeliverable[];
    summary: { reservedBudget: number; remainingBudget: number; invited: number; accepted: number; declined: number; draft: number };
    publishedAt: string | null;
    createdAt: string;
    permissions: { actions: string[]; editableFields: string[] };
}

export interface FormField {
    id: string;
    label: string;
    type: string;
    required: boolean;
    help?: string;
    min?: number;
    maxLength?: number;
    options?: { value: string; label: string }[];
    itemFields?: FormField[];
}
export interface CampaignForm {
    version: number;
    sections: { id: string; label: string; fields: FormField[] }[];
}

export interface Option {
    id: string;
    name: string;
    niche: string | null;
}

// Corpul cererii de creare: aceleași id-uri ca în formular (sumele în bani, datele ISO cu fus orar).
export interface CampaignInput {
    title: string;
    product: string;
    description?: string | null;
    festivalId?: string | null;
    startsAt?: string | null;
    endsAt?: string | null;
    discountCode?: string | null;
    targetUrl?: string | null;
    budget: number;
    cpm: number;
    requirements: { text: string; type: RequirementType }[];
    deliverables: { creatorId: string; slots: { platform: Platform; count: number }[]; deadline: string; fee: number; expectedViews: number }[];
    publish: boolean;
}

// Aceeași campanie văzută de influencer: aceleași chei, dar fără datele comerciale ale brandului (null).
export type CampaignDetail = Omit<SponsorCampaign, "budget" | "cpm" | "summary"> & {
    budget: number | null;
    cpm: number | null;
    summary: Partial<SponsorCampaign["summary"]> | Record<string, number | null>;
};

export const getSponsorDashboard = () => api<SponsorDashboard>("get", "/sponsor/dashboard");
export const getSponsorCampaigns = () => api<SponsorCampaign[]>("get", "/sponsor/campaigns?limit=100");
export const getCampaignForm = () => api<CampaignForm>("get", "/sponsor/campaigns/form");
export const getOptions = (type: "CREATOR" | "FESTIVAL") => api<Option[]>("get", `/sponsor/campaigns/options?type=${type}&limit=100`);
export const createCampaign = (input: CampaignInput) => api<SponsorCampaign>("post", "/sponsor/campaigns", input);
export const publishCampaign = (id: string) => api<SponsorCampaign>("post", `/sponsor/campaigns/${id}/publish`);
export const cancelCampaign = (id: string) => api<SponsorCampaign>("post", `/sponsor/campaigns/${id}/cancel`, {});

// Etichetele sunt getter-e, ca să urmeze limba aleasă (se citesc la fiecare randare)
export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
    get DRAFT() { return tr("Ciornă", "Draft"); },
    get ACTIVE() { return tr("Activă", "Active"); },
    get COMPLETED() { return tr("Încheiată", "Completed"); },
    get CANCELLED() { return tr("Anulată", "Cancelled"); },
};

export const INVITATION_LABEL: Record<InvitationStatus, string> = {
    get DRAFT() { return tr("Neinvitat", "Not invited"); },
    get INVITED() { return tr("Așteaptă răspuns", "Awaiting reply"); },
    get ACCEPTED() { return tr("A acceptat", "Accepted"); },
    get DECLINED() { return tr("A refuzat", "Declined"); },
    get EXPIRED() { return tr("Invitație expirată", "Invitation expired"); },
    get REVOKED() { return tr("Invitație retrasă", "Invitation withdrawn"); },
};

// Dashboard-ul brandului e deocamdată o copie a celui de influencer: aceleași componente, cu datele brandului
// aduse la forma lor (o campanie = un rând, termenul = finalul campaniei, onorariul = bugetul).
export function asInfluencerCampaigns(campaigns: SponsorCampaign[]): InfluencerCampaign[] {
    return campaigns
        .filter(c => c.status !== "CANCELLED")
        .map(c => {
            const lastDeadline = c.deliverables.map(d => d.deadline).sort().at(-1) ?? null;
            const working = c.deliverables.filter(d => d.status === "ACCEPTED");
            return {
                id: c.id,
                title: c.title,
                status: c.status,
                brandName: working.map(d => d.creatorName).filter(Boolean).join(", ") || tr("Fără influenceri acceptați", "No accepted influencers"),
                deliverables: [
                    {
                        deadline: c.endsAt ?? lastDeadline ?? c.createdAt,
                        fee: c.budget,
                        expectedViews: working.reduce((t, d) => t + d.expectedViews, 0),
                        slots: working.flatMap(d => d.slots),
                    },
                ],
            };
        });
}

export function scoreHistory(dashboard: SponsorDashboard, campaigns: SponsorCampaign[]): InfluencerDashboard["scoreHistory"] {
    const titles = new Map(campaigns.map(c => [c.id, c.title]));
    return dashboard.recentReports
        .filter(r => r.score != null)
        .map(r => ({ campaignId: r.campaignId, title: titles.get(r.campaignId) ?? tr("Campanie", "Campaign"), score: r.score!, at: r.createdAt }))
        .sort((a, b) => a.at.localeCompare(b.at));
}
