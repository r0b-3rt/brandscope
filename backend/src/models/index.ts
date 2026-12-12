import "../core/db/setup.js";

/** Toate modelele Mongoose, într-un singur loc (pentru seed, indexuri și teste). */
export { RateLimitModel } from "../core/middleware/rateLimitStore.js";
export { EmailTokenModel } from "../modules/auth/emailTokens.model.js";
export { RevokedSessionModel } from "../modules/auth/revokedSessions.model.js";
export { CampaignModel } from "../modules/campaigns/campaigns.model.js";
export { ConnectedAccountModel } from "../modules/connected-accounts/connectedAccounts.model.js";
export { ContactMessageModel } from "../modules/contact/contactMessages.model.js";
export { StandModel } from "../modules/live/stands.model.js";
export { MessageModel } from "../modules/messages/messages.model.js";
export { MetricSnapshotModel } from "../modules/metrics/metricSnapshots.model.js";
export { MembershipModel } from "../modules/organizations/memberships.model.js";
export { OrganizationModel } from "../modules/organizations/organizations.model.js";
export { ReportModel } from "../modules/reports/reports.model.js";
export { SalesUploadModel } from "../modules/sales-data/salesUploads.model.js";
export { SensorCountModel } from "../modules/sensors/sensorCounts.model.js";
export { PerformanceScenarioModel } from "../modules/simulation/performanceScenarios.model.js";
export { SubmissionModel } from "../modules/submissions/submissions.model.js";
export { TrackingLinkModel } from "../modules/tracking/trackingLinks.model.js";
export { UserModel } from "../modules/users/users.model.js";

import { RateLimitModel } from "../core/middleware/rateLimitStore.js";
import { EmailTokenModel } from "../modules/auth/emailTokens.model.js";
import { RevokedSessionModel } from "../modules/auth/revokedSessions.model.js";
import { CampaignModel } from "../modules/campaigns/campaigns.model.js";
import { ConnectedAccountModel } from "../modules/connected-accounts/connectedAccounts.model.js";
import { ContactMessageModel } from "../modules/contact/contactMessages.model.js";
import { StandModel } from "../modules/live/stands.model.js";
import { MessageModel } from "../modules/messages/messages.model.js";
import { MetricSnapshotModel } from "../modules/metrics/metricSnapshots.model.js";
import { MembershipModel } from "../modules/organizations/memberships.model.js";
import { OrganizationModel } from "../modules/organizations/organizations.model.js";
import { ReportModel } from "../modules/reports/reports.model.js";
import { SalesUploadModel } from "../modules/sales-data/salesUploads.model.js";
import { SensorCountModel } from "../modules/sensors/sensorCounts.model.js";
import { PerformanceScenarioModel } from "../modules/simulation/performanceScenarios.model.js";
import { SubmissionModel } from "../modules/submissions/submissions.model.js";
import { TrackingLinkModel } from "../modules/tracking/trackingLinks.model.js";
import { UserModel } from "../modules/users/users.model.js";

export const allModels = [
  UserModel,
  OrganizationModel,
  MembershipModel,
  EmailTokenModel,
  RevokedSessionModel,
  RateLimitModel,
  CampaignModel,
  SubmissionModel,
  ConnectedAccountModel,
  MetricSnapshotModel,
  ReportModel,
  StandModel,
  SensorCountModel,
  SalesUploadModel,
  TrackingLinkModel,
  MessageModel,
  ContactMessageModel,
  PerformanceScenarioModel,
] as const;

/** Creează/actualizează indexurile din scheme și le șterge pe cele care nu mai există în cod. */
export async function syncAllIndexes(): Promise<Record<string, string[]>> {
  const dropped: Record<string, string[]> = {};
  for (const m of allModels) {
    dropped[m.collection.collectionName] = await m.syncIndexes();
  }
  return dropped;
}
