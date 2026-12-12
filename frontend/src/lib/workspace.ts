import { api, apiUpload } from "./api";
import type { Platform } from "./influencer";
import type { CampaignDetail } from "./sponsor";

// Spațiul de lucru al unei campanii: clipurile (versiuni, analiza AI, aprobare, postare) și rapoartele.
// Contractul cu backend-ul: backend/docs/api.md, secțiunile „Trimitere, aprobare și postare” și „Rapoarte”.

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
    submissionId: string | null;
    milestone: "24H" | "7D" | "MANUAL";
    status: "PENDING" | "GENERATING" | "READY" | "FAILED";
    score: number | null;
    scheduledFor: string | null;
    createdAt: string;
    error: string | null;
    highlights: { views: number | null; engagementRate: number | null; adsLabel: string | null; source: string | null } | null;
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
export const draftFeedback = (submissionId: string) => api<{ text: string; source: string }>("post", "/sponsor/ai/draft-feedback", { submissionId });
export const getBrandReports = (campaignId: string) => api<ReportSummary[]>("get", `/sponsor/campaigns/${campaignId}/reports?limit=100`);
export const generateReport = (campaignId: string, submissionId: string) =>
    api<ReportSummary>("post", `/sponsor/campaigns/${campaignId}/reports`, { submissionId, requestId: crypto.randomUUID() });
export const reportPdfUrl = (id: string) => `/api/sponsor/reports/${id}/pdf`;

export const MILESTONE_LABEL: Record<ReportSummary["milestone"], string> = { "24H": "La 24 de ore", "7D": "La 7 zile", MANUAL: "La cerere" };

// „0:03”
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
