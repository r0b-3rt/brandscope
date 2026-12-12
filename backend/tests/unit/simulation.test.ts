import { describe, expect, it } from "vitest";
import { DEFAULT_SCENARIOS, jitterFor, SAMPLE_HOURS, simulateMetrics } from "../../src/modules/simulation/simulation.service.js";

const scenario = (key: string) => DEFAULT_SCENARIOS.find((item) => item.key === key)!;

describe("scenarii de performanță simulate", () => {
  it("la 7 zile ajunge la ținta × reachFactor și crește monoton", () => {
    for (const item of DEFAULT_SCENARIOS) {
      expect(simulateMetrics(item, 10000, "INSTAGRAM", 168).views).toBe(Math.round(10000 * item.reachFactor));
      const views = SAMPLE_HOURS.map((hour) => simulateMetrics(item, 10000, "INSTAGRAM", hour).views);
      expect(views[0]).toBe(0);
      expect(views).toEqual([...views].sort((a, b) => a - b));
    }
  });

  it("viralul crește mai repede decât pornirea lentă, iar TikTok nu are salvări", () => {
    const at24 = (key: string) => simulateMetrics(scenario(key), 10000, "TIKTOK", 24);
    expect(at24("viral").views / (10000 * 3.4)).toBeGreaterThan(at24("lent").views / (10000 * 1.35));
    expect(at24("viral").saves).toBeNull();
    expect(simulateMetrics(scenario("tinta"), 10000, "INSTAGRAM", 24).saves).toBeGreaterThan(0);
    expect(at24("controversat").sentimentPositive).toBeLessThan(0.5);
  });

  it("variația per postare e stabilă și mică", () => {
    expect(jitterFor("abc")).toBe(jitterFor("abc"));
    for (const id of ["a", "b", "c", "d"]) {
      expect(jitterFor(id)).toBeGreaterThanOrEqual(0.92);
      expect(jitterFor(id)).toBeLessThanOrEqual(1.08);
    }
  });
});
