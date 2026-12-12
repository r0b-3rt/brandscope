import { describe, expect, it } from "vitest";
import {
  adViewsEquivalent,
  adsComparisonRatio,
  averageScore,
  computeScore,
  engagementRate,
  festivalProfit,
  formatLei,
  formatMultiplier,
  trafficEffect,
  viewsProgress,
} from "../../src/core/utils/metrics.js";

describe("reclame", () => {
  it("buget / CPM × 1000", () => {
    // 1.500 lei la CPM 25 lei → 60.000 de afișări
    expect(adViewsEquivalent(150_000, 2_500)).toBe(60_000);
    expect(adViewsEquivalent(0, 2_500)).toBeNull();
    expect(adViewsEquivalent(150_000, 0)).toBeNull();
    expect(adViewsEquivalent(null, 2_500)).toBeNull();
  });

  it("views reale / views din reclame", () => {
    expect(adsComparisonRatio(126_000, 150_000, 2_500)).toBeCloseTo(2.1);
    expect(adsComparisonRatio(null, 150_000, 2_500)).toBeNull();
    expect(formatMultiplier(2.1)).toBe("2,1x");
    expect(formatMultiplier(0.456)).toBe("0,5x");
  });
});

describe("engagement", () => {
  it("adună doar ce se știe; salvările lipsă nu se inventează", () => {
    expect(engagementRate(1000, { likes: 50, comments: 10, shares: 20, saves: null })).toBeCloseTo(0.08);
    expect(engagementRate(1000, { likes: 50, comments: 10, shares: 20, saves: 20 })).toBeCloseTo(0.1);
    expect(engagementRate(1000, {})).toBeNull();
    expect(engagementRate(0, { likes: 5 })).toBeNull();
  });
});

describe("nota 0–10", () => {
  const full = {
    requirementsPassed: 3,
    requirementsTotal: 3,
    views: 100_000,
    expectedViews: 50_000,
    likes: 8_000,
    comments: 500,
    shares: 1_500,
    saves: 0,
    cost: 75_000, // 750 lei la CPM 25 lei → 30.000 de afișări; 100.000 reale = 3,3x (plafonat)
    cpm: 2_500,
    sentimentPositive: 1,
  };

  it("totul la maxim → 10", () => {
    const r = computeScore(full);
    expect(r.score).toBe(10);
    expect(r.missing).toEqual([]);
  });

  it("greutăți 25/25/20/20/10", () => {
    // brief 2/4 = 0,5; views 0,5; engagement 0,04/0,08 = 0,5; cost 1x/2 = 0,5; sentiment 0,5 → 5
    const r = computeScore({
      requirementsPassed: 2,
      requirementsTotal: 4,
      views: 60_000,
      expectedViews: 120_000,
      likes: 2_400,
      comments: 0,
      shares: 0,
      cost: 150_000,
      cpm: 2_500,
      sentimentPositive: 0.5,
    });
    expect(r.score).toBe(5);

    // Doar briefului îi lipsește o cerință din 4 → 10 − 0,25 × 2,5 = 9,4 (rotunjit)
    expect(computeScore({ ...full, requirementsPassed: 3, requirementsTotal: 4 }).score).toBe(9.4);
  });

  it("componentă lipsă → greutatea se împarte proporțional, iar raportul o listează", () => {
    const r = computeScore({ ...full, sentimentPositive: null, requirementsPassed: 0 });
    // brief 0, restul 1; prezente: 0,25+0,25+0,2+0,2 = 0,9 → (0,65/0,9)×10 = 7,2
    expect(r.score).toBe(7.2);
    expect(r.missing).toEqual(["sentiment"]);
    expect(r.components.sentiment).toEqual({ value: null, weight: 0.1, effectiveWeight: 0 });
    expect(r.components.brief.effectiveWeight).toBeCloseTo(0.2778, 4);
    const total = Object.values(r.components).reduce((s, c) => s + c.effectiveWeight, 0);
    expect(total).toBeCloseTo(1, 3);
  });

  it("valorile peste obiectiv sunt plafonate la 1", () => {
    const r = computeScore({ views: 1_000_000, expectedViews: 10 });
    expect(r.components.views.value).toBe(1);
    expect(r.score).toBe(10);
  });

  it("fără nicio componentă → fără notă", () => {
    const r = computeScore({});
    expect(r.score).toBeNull();
    expect(r.missing).toHaveLength(5);
  });

  it("media notelor; fără rapoarte → null", () => {
    expect(averageScore([8, 7, null, 6.5])).toBe(7.2);
    expect(averageScore([])).toBeNull();
  });

  it("progres și profit", () => {
    expect(viewsProgress(30_000, 50_000)).toBe(0.6);
    expect(viewsProgress(30_000, 0)).toBeNull();
    expect(festivalProfit([500_000, 300_000], 200_000)).toBe(600_000);
    expect(formatLei(123_450)).toMatch(/^1\.234,50\s?lei$/);
  });
});

describe("efectul clipului asupra traficului", () => {
  const postedAt = new Date("2026-07-10T16:00:00Z"); // 19:00 București (vara)
  const minutes = (fromIso: string, n: number, perMinute: (i: number) => number) =>
    Array.from({ length: n }, (_, i) => ({
      minute: new Date(new Date(fromIso).getTime() + i * 60_000),
      count: perMinute(i),
    }));

  it("60 de minute înainte față de 3 ore după", () => {
    const counts = [
      ...minutes("2026-07-10T15:00:00Z", 60, (i) => (i % 3 === 0 ? 1 : 0)), // 20 pe oră
      ...minutes("2026-07-10T16:00:00Z", 180, (i) => (i < 60 ? (i % 2 === 0 ? 1 : 0) : 1)), // 30, 60, 60
      ...minutes("2026-07-10T19:00:00Z", 60, () => 5), // după fereastră: ignorat
    ];
    const r = trafficEffect(counts, postedAt);
    expect(r.beforePerHour).toBe(20);
    expect(r.afterPerHour).toBe(50);
    expect(r.change).toBe(1.5);
    expect(r.coverage).toEqual({ beforeMinutes: 60, afterMinutes: 180 });
    expect(r.disclaimer).toContain("alături de alți factori");
  });

  it("aplică factorul de calibrare; fără trafic înainte → change null", () => {
    const counts = minutes("2026-07-10T16:00:00Z", 180, () => 1);
    const r = trafficEffect(counts, postedAt, 0.5);
    expect(r.afterPerHour).toBe(30);
    expect(r.beforePerHour).toBe(0);
    expect(r.change).toBeNull();
  });
});
