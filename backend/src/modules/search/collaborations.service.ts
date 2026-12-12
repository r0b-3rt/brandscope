import { Types } from "mongoose";
import { CampaignModel, deliverableStatus } from "../campaigns/campaigns.model.js";
import { reportSource } from "../campaigns/campaigns.service.js";
import { ReportModel } from "../reports/reports.model.js";
import { SubmissionModel } from "../submissions/submissions.model.js";

export interface Collaboration {
  campaigns: number;
  postedVideos: number;
  /** Media notelor (cel mai recent raport al fiecărui video), `null` dacă nu există rapoarte cu notă. */
  averageScore: number | null;
  last: { campaignId: string; campaignTitle: string; score: number | null; reportedAt: Date | null; source: string | null } | null;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Ce au făcut influencerii împreună cu acest brand: campanii, video-uri postate, note. */
export async function collaborationHistory(brandId: string, creatorIds: (string | Types.ObjectId)[]): Promise<Map<string, Collaboration>> {
  const result = new Map<string, Collaboration>();
  if (!creatorIds.length) return result;
  const ids = creatorIds.map((id) => new Types.ObjectId(String(id)));
  const campaigns = await CampaignModel.find({ brandId, "deliverables.creatorId": { $in: ids } })
    .select("title deliverables.creatorId deliverables.status createdAt").lean();
  if (!campaigns.length) return result;
  const titles = new Map(campaigns.map((c) => [String(c._id), c.title]));
  const posted = await SubmissionModel.find({ campaignId: { $in: campaigns.map((c) => c._id) }, creatorId: { $in: ids }, status: "POSTED" })
    .select("campaignId creatorId").lean();
  const reports = await ReportModel.find({
    type: "CAMPAIGN", brandId, status: "READY", submissionId: { $in: posted.map((s) => s._id) },
  }).select("submissionId campaignId score createdAt data.source").sort({ createdAt: -1, _id: -1 }).lean();

  // Cel mai recent raport pentru fiecare video.
  const latestBySubmission = new Map<string, (typeof reports)[number]>();
  for (const r of reports) if (!latestBySubmission.has(String(r.submissionId))) latestBySubmission.set(String(r.submissionId), r);

  for (const creatorId of ids.map(String)) {
    const own = campaigns.filter((c) => c.deliverables.some((d) =>
      String(d.creatorId) === creatorId && deliverableStatus(d) === "ACCEPTED"));
    if (!own.length) continue;
    const videos = posted.filter((s) => String(s.creatorId) === creatorId);
    const latest = videos.map((v) => latestBySubmission.get(String(v._id))).filter((r) => r !== undefined);
    const scored = latest.filter((r) => typeof r.score === "number");
    const newest = latest.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    const lastCampaign = newest
      ? { id: String(newest.campaignId), title: titles.get(String(newest.campaignId)) ?? "" }
      : (() => { const c = own.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]!; return { id: String(c._id), title: c.title }; })();
    result.set(creatorId, {
      campaigns: own.length,
      postedVideos: videos.length,
      averageScore: scored.length ? round1(scored.reduce((s, r) => s + r.score!, 0) / scored.length) : null,
      last: {
        campaignId: lastCampaign.id, campaignTitle: lastCampaign.title,
        score: newest?.score ?? null, reportedAt: newest?.createdAt ?? null, source: newest ? reportSource(newest.data) : null,
      },
    });
  }
  return result;
}
