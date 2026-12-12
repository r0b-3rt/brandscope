import type { Types } from "mongoose";
import { randomUUID } from "node:crypto";
import { logger } from "../../config/logger.js";
import { averageScore } from "../../core/utils/metrics.js";
import { OrganizationModel } from "../../modules/organizations/organizations.model.js";
import { buildCampaignReport } from "../../modules/reports/reportBuilder.service.js";
import { ReportModel } from "../../modules/reports/reports.model.js";
import { SubmissionModel } from "../../modules/submissions/submissions.model.js";

export async function processReport(id: string, lastAttempt: boolean) {
  const token = randomUUID();
  const report = await ReportModel.findOneAndUpdate(
    { _id: id, type: "CAMPAIGN", status: { $in: ["PENDING", "GENERATING"] } },
    { $set: { status: "GENERATING", generationToken: token } },
    { new: true },
  );
  if (!report) return;

  const filter = { _id: id, generationToken: token, status: "GENERATING" };
  try {
    const data = await buildCampaignReport(report);
    const submission = report.submissionId
      ? await SubmissionModel.findById(report.submissionId).select("creatorId").lean()
      : null;
    const result = await ReportModel.updateOne(filter, {
      $set: { data, score: data.score.score, status: "READY", error: null, creatorId: submission?.creatorId ?? null },
      $unset: { generationToken: "" },
    });
    if (result.modifiedCount) await refreshCreatorRating(report.submissionId).catch(() => {
      logger.warn({ reportId: id }, "Ratingul influencerului nu a putut fi actualizat.");
    });
  } catch (error) {
    if (!lastAttempt) throw error;
    await ReportModel.updateOne(filter, {
      $set: { status: "FAILED", error: "Raportul nu a putut fi generat." },
      $unset: { generationToken: "" },
    });
    logger.error({ reportId: id, errorType: error instanceof Error ? error.name : "Unknown" }, "Generarea raportului a eșuat.");
  }
}

async function refreshCreatorRating(submissionId: Types.ObjectId | null | undefined) {
  if (!submissionId) return;
  const submission = await SubmissionModel.findById(submissionId).select("creatorId").lean();
  if (!submission) return;
  const ids = await SubmissionModel.distinct("_id", { creatorId: submission.creatorId, status: "POSTED" });
  const scores = await ReportModel.find({ submissionId: { $in: ids }, type: "CAMPAIGN", status: "READY" }).select("score").lean();
  await OrganizationModel.updateOne({ _id: submission.creatorId, type: "CREATOR" }, {
    $set: { rating: averageScore(scores.map(({ score }) => score)) },
  });
}
