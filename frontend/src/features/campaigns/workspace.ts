import { tr } from "@/shared/i18n/tr";
import { api, apiUpload } from "@/shared/lib/api";
import type { Platform } from "@/features/influencer/influencer";
import type { CampaignDetail } from "@/features/sponsor/sponsor";

// Spațiul de lucru al unei campanii: clipurile (versiuni, analiza AI, aprobare, postare) și rapoartele.
// Contractul cu backend-ul: docs/api.md, secțiunile „Trimitere, aprobare și postare” și „Rapoarte”.

export type Role = "BRAND" | "CREATOR";
export type SubmissionStatus = "UPLOADED" | "ANALYZING" | "ANALYZED" | "ANALYSIS_FAILED" | "SENT" | "CHANGES_REQUESTED" | "APPROVED" | "POSTED";

export interface Submission {
    id: string;
    campaignId: string;
    platform: Platform;
    slotNumber: number;
    version: number;
    status: SubmissionStatus;
    video: { durationSec: number; url: string };
    // editarea cerută de brand în cuvinte (Claude scrie planul, serverul îl aplică)
    aiEdit: null | {
        status: "PROCESSING" | "READY" | "FAILED";
        prompt: string;
        summary: string;
        notPossible: string[];
        error: string | null;
        durationSec: number | null;
        url: string | null;
        history: { prompt: string; summary: string; at: string }[];
        requestedAt: string;
        finishedAt: string | null;
    };
    // clipul de postat, după aprobare: versiunea editată cu AI sau originalul
    finalVideo: null | { edited: boolean; downloadUrl: string };
    score: number | null;
    sponsorDecision: { decision: "APPROVED" | "CHANGES_REQUESTED"; message: string; at: string } | null;
    postLinks: { url: string; externalId: string | null; postedAt: string }[];
    analysis: null | {
        source: "AI" | "SAVED" | "MOCK" | "TEMPLATE";
        summary: string;
        error: string | null;
        highlights: { second: number; text: string }[];
        requirements: { requirementId: string; passed: boolean; second: number | null; evidence: string; frameUrl: string | null }[];
    };
}

export interface ReportSummary {
    id: string;
    campaignId: string;
    submissionId: string | null;
    milestone: "24H" | "7D" | "MANUAL";
    simulatedHours: number | null;
    status: "PENDING" | "GENERATING" | "READY" | "FAILED";
    score: number | null;
    scheduledFor: string | null;
    createdAt: string;
    error: string | null;
    highlights: { views: number | null; engagementRate: number | null; adsLabel: string | null; source: string | null; scenario?: string | null } | null;
}

export type ScoreKey = "brief" | "views" | "engagement" | "cost" | "sentiment";

// Raportul complet (aceleași cifre pentru brand și influencer; PDF doar la brand)
export interface FullReport extends ReportSummary {
    pdfUrl: string | null;
    data: {
        campaign: { title: string; product: string };
        creator: { name: string };
        platform: Platform;
        postedAt: string;
        postUrl: string | null;
        asOf: string;
        generatedAt: string;
        source: "MOCK" | "MANUAL" | "REAL" | null;
        capturedAt: string | null;
        metrics: { views: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null };
        unavailable: string[];
        engagementRate: number | null;
        viewsProgress: number | null;
        expectedViews: number;
        fee: number;
        adsBudget: number;
        cpm: number;
        history: { capturedAt: string; views: number; source: string }[];
        sentiment: { positive: number; source: string } | null;
        ads: { adViews: number | null; ratio: number | null; label: string | null };
        score: { score: number | null; components: Record<ScoreKey, { value: number | null; weight: number; effectiveWeight: number }>; missing: ScoreKey[] };
        brief: {
            summary: string | null;
            source: string | null;
            passed: number | null;
            total: number;
            requirements: { id: string; text: string; passed: boolean | null; second: number | null; evidence: string | null; frameUrl: string | null }[];
        } | null;
        tracking: { code: string; clicks: number; discountCode: string | null; source: string } | null;
        sales: { codeUses: number; codeRevenue: number; source: string } | null;
        trafficEffect: { beforePerHour: number; afterPerHour: number; change: number | null; disclaimer: string } | null;
        videoUrl: string | null;
        narrative: { source: "ai" | "template"; summary: string; strengths: string[]; improvements: string[]; recommendation: string };
        simulation: { scenario: { key: string; label: string; description: string }; horizonHours: number | null; hoursSincePost: number } | null;
    } | null;
}

const base = (role: Role) => (role === "BRAND" ? "/sponsor" : "/influencer");

export const getCampaign = (role: Role, id: string) => api<CampaignDetail>("get", `${base(role)}/campaigns/${id}`);
export const getSubmission = (role: Role, id: string) => api<Submission>("get", `${base(role)}/submissions/${id}`);

// Influencer
export function uploadClip(campaignId: string, platform: Platform, slotNumber: number, file: File, onProgress?: (f: number) => void) {
    const form = new FormData();
    form.append("platform", platform);
    form.append("slotNumber", String(slotNumber));
    form.append("video", file);
    return apiUpload<Submission>(`/influencer/campaigns/${campaignId}/submissions`, form, onProgress);
}
export const sendClip = (id: string) => api<Submission>("post", `/influencer/submissions/${id}/send`, {});
export const markPosted = (id: string, url: string) => api<Submission>("post", `/influencer/submissions/${id}/posted`, { url });
export const getCreatorReports = (campaignId: string) => api<ReportSummary[]>("get", `/influencer/campaigns/${campaignId}/reports`);

// Brand
export const approveClip = (id: string, message: string) => api<Submission>("post", `/sponsor/submissions/${id}/approve`, message ? { message } : {});
export const requestChanges = (id: string, message: string) => api<Submission>("post", `/sponsor/submissions/${id}/request-changes`, { message });
export const requestAiEdit = (id: string, prompt: string) => api<Submission>("post", `/sponsor/submissions/${id}/ai-edit`, { prompt });
export const discardAiEdit = (id: string) => api<Submission>("delete", `/sponsor/submissions/${id}/ai-edit`);
export const draftFeedback = (submissionId: string) => api<{ text: string; source: string }>("post", "/sponsor/ai/draft-feedback", { submissionId });
export const getBrandReports = (campaignId: string) => api<ReportSummary[]>("get", `/sponsor/campaigns/${campaignId}/reports?limit=100`);
export type Horizon = "NOW" | "24H" | "7D";
export const generateReport = (campaignId: string, submissionId: string, horizon: Horizon = "NOW") =>
    api<ReportSummary>("post", `/sponsor/campaigns/${campaignId}/reports`, { submissionId, horizon, requestId: crypto.randomUUID() });
export const getReport = (role: Role, id: string) => api<FullReport>("get", `${base(role)}/reports/${id}`);
// „mock” = date de exemplu (fără conturi TikTok / Instagram conectate): se pot simula 24 de ore / 7 zile
export const getDataMode = () => api<{ dataMode: "mock" | "live" }>("get", "/health").then(h => h.dataMode);
export const reportTitle = (r: Pick<ReportSummary, "milestone" | "simulatedHours">) =>
    r.simulatedHours ? tr(`Simulare la ${r.simulatedHours === 168 ? "7 zile" : `${r.simulatedHours} de ore`}`, `Simulation at ${r.simulatedHours === 168 ? "7 days" : `${r.simulatedHours} hours`}`) : MILESTONE_LABEL[r.milestone];
export const reportPdfUrl = (id: string) => `/api/sponsor/reports/${id}/pdf`;

export const MILESTONE_LABEL: Record<ReportSummary["milestone"], string> = {
    get "24H"() { return tr("La 24 de ore", "At 24 hours"); },
    get "7D"() { return tr("La 7 zile", "At 7 days"); },
    get MANUAL() { return tr("La cerere", "On request"); },
};

// „0:03”
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Raportul întregii colaborări cu un influencer într-o campanie (toate clipurile)
export interface CollaborationVideo {
    platform: Platform;
    slotNumber: number;
    submissionId: string | null;
    status: SubmissionStatus | "EMPTY";
    postedAt: string | null;
    postUrl: string | null;
    report: {
        id: string;
        score: number | null;
        hours: number;
        simulated: boolean;
        scenario: string | null;
        views: number | null;
        engagementRate: number | null;
        briefPassed: number | null;
        briefTotal: number;
    } | null;
}

export interface Collaboration {
    campaign: { id: string; title: string; product: string; status: string; discountCode: string | null };
    brand: { name: string };
    creator: { id: string; name: string; niche: string | null; rating: number | null };
    fee: number;
    cpm: number;
    videosPlanned: number;
    videosPosted: number;
    videosReported: number;
    score: number | null;
    verdict: { level: "AGAIN" | "MAYBE" | "NO" | "PENDING"; label: string };
    totals: {
        views: number | null;
        likes: number | null;
        comments: number | null;
        shares: number | null;
        saves: number | null;
        engagementRate: number | null;
        targetViews: number;
        viewsProgress: number | null;
        costPerThousand: number | null;
        ads: { adViews: number | null; ratio: number | null; label: string | null };
        clicks: number | null;
        codeUses: number | null;
        codeRevenue: number | null;
        briefPassed: number | null;
        briefTotal: number;
    };
    simulated: boolean;
    videos: CollaborationVideo[];
    narrative: { source: "ai" | "template"; summary: string; strengths: string[]; improvements: string[]; recommendation: string };
}

export interface Recommendation {
    id: string;
    name: string;
    niche: string | null;
    rating: number | null;
    accounts: { platform: Platform; handle: string; followers: number | null }[];
    matchScore: number;
    why: string;
}

export const getCollaboration = (role: Role, campaignId: string, creatorId: string) =>
    api<Collaboration>("get", role === "BRAND" ? `/sponsor/campaigns/${campaignId}/collaborations/${creatorId}` : `/influencer/campaigns/${campaignId}/collaboration`);
export const getRecommendations = (campaignId: string, creatorId: string) =>
    api<{ source: "ai" | "template"; candidates: Recommendation[] }>("get", `/sponsor/campaigns/${campaignId}/collaborations/${creatorId}/recommendations`);
export const collaborationPath = (role: Role, campaignId: string, creatorId: string) =>
    role === "BRAND" ? `/cont/campanii/${campaignId}/colaborare/${creatorId}` : `/cont/campanii/${campaignId}/colaborare`;
