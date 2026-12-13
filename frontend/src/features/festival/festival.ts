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

// ---------- Setările festivalului: datele, standurile (cu senzorii ESP32) și echipa ----------

export interface FestivalAccount {
    id: string;
    name: string;
    startsAt: string | null;
    endsAt: string | null;
    /** Costurile festivalului, în bani. */
    costs: number;
}

export interface Stand {
    id: string;
    name: string;
    brandId: string;
    brandName: string | null;
    x: number;
    y: number;
    fee: number;
    calibration: number;
    lastSeenAt: string | null;
}

/** Ce se pune în ESP32. Cheia vine o singură dată (la creare sau la schimbare). */
export interface SensorSetup {
    standId: string;
    key: string;
    endpoint: string;
    header: string;
    note: string;
}

export interface FestivalMember {
    id: string;
    email: string | null;
    role: "OWNER" | "MEMBER";
    canViewStats: boolean;
}

export const getFestivalAccount = () => api<FestivalAccount>("get", "/festival/account");
export const updateFestivalAccount = (body: Partial<Pick<FestivalAccount, "name" | "startsAt" | "endsAt" | "costs">>) =>
    api<FestivalAccount>("patch", "/festival/account", body);

export const getStands = () => api<Stand[]>("get", "/festival/stands");
export const searchBrands = (q: string) => api<{ id: string; name: string; niche: string | null }[]>("get", `/festival/brands?q=${encodeURIComponent(q)}`);
export const createStand = (body: { brandId: string; name: string; x: number; y: number; fee?: number }) =>
    api<Stand & { sensor: SensorSetup }>("post", "/festival/stands", body);
export const updateStand = (id: string, body: Partial<Pick<Stand, "name" | "x" | "y" | "fee" | "calibration">>) => api<Stand>("patch", `/festival/stands/${id}`, body);
export const rotateSensorKey = (id: string) => api<Stand & { sensor: SensorSetup }>("post", `/festival/stands/${id}/sensor-key`, {});

export const getMembers = () => api<FestivalMember[]>("get", "/festival/members");
export const addMember = (email: string, canViewStats: boolean) =>
    api<{ email: string; activationLink?: string }>("post", "/festival/members", { email, canViewStats });
export const setMemberStats = (id: string, canViewStats: boolean) => api<FestivalMember>("patch", `/festival/members/${id}`, { canViewStats });
