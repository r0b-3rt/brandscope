import type { DataSource, Platform, SensorSource } from "../../core/db/enums.js";
import type { TrafficEffect } from "../../core/utils/metrics.js";

export interface ReportSnapshot {
  capturedAt: Date;
  source: DataSource;
  views: number;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  sentimentPositive?: number | null;
}

export interface ReportFacts {
  campaign: { title: string; product: string };
  creator: { name: string };
  platform: Platform;
  postedAt: Date;
  postUrl: string | null;
  asOf: Date;
  generatedAt: Date;
  snapshot: ReportSnapshot | null;
  history: { capturedAt: Date; views: number; source: DataSource }[];
  expectedViews: number;
  fee: number;
  adsBudget: number;
  cpm: number;
  brief: {
    summary: string | null;
    source: string | null;
    passed: number | null;
    total: number;
    requirements: {
      id: string;
      text: string;
      passed: boolean | null;
      second: number | null;
      evidence: string | null;
      framePath: string | null;
    }[];
  };
  tracking: { code: string; clicks: number; discountCode: string | null; observedAt: Date; source: DataSource } | null;
  sales: { codeUses: number; codeRevenue: number; source: DataSource } | null;
  trafficEffect: (TrafficEffect & { source: SensorSource }) | null;
  mediaPaths: { video: string | null };
}
