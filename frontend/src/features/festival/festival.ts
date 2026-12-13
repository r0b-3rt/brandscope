import { api } from "@/shared/lib/api";
import type { Platform } from "@/features/influencer/influencer";

// Contractul cu backend-ul: docs/api.md, secțiunea „Festival”. Sumele sunt în bani (subunități).

export interface FestivalDashboard {
    festival: { id: string; name: string; startsAt: string | null; endsAt: string | null };
    sponsors: number;
    influencers: number;
    stands: number;
    posts: number;
    profit: { standFees: number; costs: number; profit: number };
    traffic: { last24h: number; last15min: number; standsOnline: number; label: string };
}

export interface FestivalBrand {
    standId: string;
    standName: string;
    brandId: string;
    brandName: string;
    fee: number;
    lastSeenAt: string | null;
    traffic24h: number;
    campaigns: number;
    posts: number;
}

export interface FestivalPost {
    submissionId: string;
    creatorId: string;
    creatorName: string;
    creatorRating: number | null;
    brandName: string;
    campaignTitle: string;
    platform: Platform;
    url: string;
    postedAt: string;
    views: number | null;
    stand: { id: string; name: string } | null;
    trafficEffect: { change: number | null } | null;
}

export interface FestivalTraffic {
    label: string;
    total: { at: string; estimate: number }[];
}

export const getFestivalDashboard = () => api<FestivalDashboard>("get", "/festival/dashboard");
export const getFestivalBrands = () => api<FestivalBrand[]>("get", "/festival/sponsors");
export const getFestivalPosts = () => api<FestivalPost[]>("get", "/festival/influencers");
// ultimele 6 ore, în pași de 15 minute
export const getFestivalTraffic = () => {
    const to = new Date();
    const from = new Date(to.getTime() - 6 * 3_600_000);
    return api<FestivalTraffic>("get", `/festival/live/traffic?bucket=15&from=${from.toISOString()}&to=${to.toISOString()}`);
};
