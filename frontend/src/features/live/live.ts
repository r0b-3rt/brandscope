import { api } from "@/shared/lib/api";
import type { Platform } from "@/features/influencer/influencer";

// Contractul cu backend-ul: backend/src/modules/live. Live-ul e comun: festival, branduri, ambasadori și adminii BrandScope
// văd aceleași cifre. Sumele sunt în bani (subunități).

export type LiveRole = "ORGANIZER" | "SPONSOR" | "AMBASSADOR" | "ADMIN";
export type FestivalStatus = "LIVE" | "UPCOMING" | "ENDED";

export interface LiveFestival {
    id: string;
    name: string;
    startsAt: string | null;
    endsAt: string | null;
    status: FestivalStatus;
    role: LiveRole;
    standsOnline?: number;
    last15min?: number;
}

/** Traficul înainte și după o postare (pe oră). `final` = au trecut cele 3 ore de după. */
export interface PostImpact {
    beforePerHour: number;
    afterPerHour: number;
    change: number | null;
    afterMinutes: number;
    final: boolean;
    source: string;
    disclaimer: string;
}

export interface LivePost {
    submissionId: string;
    creator: { id: string; name: string | null; rating: number | null };
    brand: { id: string; name: string | null };
    campaign: { id: string; title: string };
    platform: Platform;
    url: string;
    postedAt: string;
    views: number | null;
    stands: { id: string; name: string }[];
    impact: { atStand: PostImpact | null; atFestival: PostImpact | null };
}

export interface HeatStand {
    standId: string;
    name: string;
    brandName: string | null;
    x: number;
    y: number;
    estimate: number;
    perHour: number;
    intensity: number;
    online: boolean;
    mine: boolean;
}

export interface LiveOverview {
    festival: { id: string; name: string; startsAt: string | null; endsAt: string | null; status: FestivalStatus };
    viewer: { role: LiveRole; organizationId: string };
    label: string;
    now: { last15min: number; lastHour: number; standsOnline: number; standsTotal: number };
    last24h: { total: number; peak: { hour: string; estimate: number } | null };
    heatmap: { windowMinutes: number; stands: HeatStand[] };
    ranking: { standId: string; name: string; brandName: string | null; last24h: number }[];
    posts: LivePost[];
}

export interface LiveTraffic {
    total: { at: string; estimate: number }[];
    posts: { submissionId: string; at: string; creatorName: string | null; brandName: string | null; platform: Platform; standIds: string[] }[];
}

export const getLiveFestivals = () => api<LiveFestival[]>("get", "/live/festivals");
export const getLiveOverview = (id: string) => api<LiveOverview>("get", `/live/festivals/${id}`);
export const getLiveTraffic = (id: string, hours = 6, bucket = 15) => {
    const to = new Date();
    const from = new Date(to.getTime() - hours * 3_600_000);
    return api<LiveTraffic>("get", `/live/festivals/${id}/traffic?bucket=${bucket}&from=${from.toISOString()}&to=${to.toISOString()}`);
};

// ---------- Festivalul văzut de brand și de ambasador ----------

export interface BrandFestival {
    festival: LiveOverview["festival"];
    role: LiveRole;
    period: { from: string; to: string };
    stands: {
        id: string; name: string; fee: number; online: boolean; visitors: number; last24h: number;
        peak: { hour: string; estimate: number } | null; rank: number; of: number;
        shareOfFestival: number | null; costPerVisitor: number | null;
    }[];
    money: {
        standFees: number; influencerFees: number; spent: number;
        revenue: number | null; codeRevenue: number | null; codeUses: number | null; salesSource: string | null;
        roi: number | null; costPerVisitor: number | null; costPerThousandViews: number | null;
    };
    campaigns: { id: string; title: string; discountCode: string | null }[];
    reach: { posts: number; views: number };
    ambassadors: { creatorId: string; name: string | null; rating: number | null; fee: number; posts: number; views: number; averageStandChange: number | null }[];
    posts: LivePost[];
}

export interface AmbassadorFestival {
    festival: LiveOverview["festival"];
    role: LiveRole;
    campaigns: { id: string; title: string; brandId: string; fee: number; deadline: string; completed: boolean }[];
    earnings: number;
    totals: { posts: number; views: number; averageStandChange: number | null };
    best: { submissionId: string; postedAt: string; brandName: string | null; impact: PostImpact | null } | null;
    ranking: { position: number | null; of: number };
    leaderboard: { creatorId: string; name: string | null; posts: number; averageStandChange: number | null }[];
    posts: LivePost[];
}

export const getMyFestivals = (role: "BRAND" | "CREATOR") => api<LiveFestival[]>("get", `/${role === "BRAND" ? "sponsor" : "influencer"}/festivals`);
export const getBrandFestival = (id: string) => api<BrandFestival>("get", `/sponsor/festivals/${id}`);
export const getAmbassadorFestival = (id: string) => api<AmbassadorFestival>("get", `/influencer/festivals/${id}`);
