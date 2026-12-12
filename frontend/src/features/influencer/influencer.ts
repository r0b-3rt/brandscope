import { api } from "@/shared/lib/api";
import type { CampaignDetail } from "@/features/sponsor/sponsor";

// Contractul cu backend-ul: docs/api.md, secțiunea „Pagini de influencer”.

export type Platform = "TIKTOK" | "INSTAGRAM" | "YOUTUBE";

export interface Dashboard {
    earned: number; // în bani (subunități)
    averageScore: number | null;
    scoreSources: string[];
    scoreHistory: { campaignId: string; title: string; score: number; at: string }[];
    deadlines: { campaignId: string; title: string; deadline: string; remainingSlots: number }[];
    viewProgress: {
        views: number | null;
        expectedViews: number;
        ratio: number | null;
        postedVideos: number;
        measuredVideos: number;
        sources: string[];
    };
    bestVideo: null | {
        views: number;
        capturedAt: string;
        source: string;
        submissionId: string;
        campaignId: string;
        title: string;
        platform: Platform;
    };
}

export interface Campaign {
    id: string;
    title: string;
    status: string;
    brandName: string;
    deliverables: {
        deadline: string;
        fee: number;
        expectedViews: number;
        slots: { platform: Platform; count: number; notStartedCount: number; videos: { id: string; status: string; state: string }[] }[];
    }[];
}

export interface Account {
    name: string;
    email: string;
    niche: string | null;
    rating: number | null;
    connectedAccounts: { platform: Platform; handle: string; followers: number | null }[];
}

export const getDashboard = () => api<Dashboard>("get", "/influencer/dashboard");
export const getAccount = () => api<Account>("get", "/influencer/account");

// Lista e paginată în backend; luăm până la 100 de campanii dintr-o cerere.
export const getCampaigns = () => api<Campaign[]>("get", "/influencer/campaigns?limit=100");

export const PLATFORM_LABEL: Record<Platform, string> = { TIKTOK: "TikTok", INSTAGRAM: "Instagram", YOUTUBE: "YouTube" };

// Starea unei campanii din punctul de vedere al influencerului: câte clipuri mai are de livrat
export function campaignProgress(c: Campaign) {
    const d = c.deliverables[0];
    const planned = d?.slots.reduce((t, s) => t + s.count, 0) ?? 0;
    const posted = d?.slots.reduce((t, s) => t + s.videos.filter(v => v.status === "POSTED").length, 0) ?? 0;
    return { planned, posted, remaining: Math.max(planned - posted, 0), deadline: d?.deadline, fee: d?.fee ?? 0 };
}

// Tab-ul „Campanii”: invitațiile și campaniile influencerului, cu tot contractul (aceleași chei ca la brand).
export const getCampaignDetails = () => api<CampaignDetail[]>("get", "/influencer/campaigns?limit=100");
export const acceptInvitation = (id: string) => api<CampaignDetail>("post", `/influencer/campaigns/${id}/accept`);
export const declineInvitation = (id: string, reason?: string) =>
    api<CampaignDetail>("post", `/influencer/campaigns/${id}/decline`, reason ? { reason } : {});
