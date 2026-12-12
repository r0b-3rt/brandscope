import { z } from "zod";

export const videoAnalysisSchema = z.object({
  requirements: z.array(z.object({
    requirementId: z.string().min(1).max(40),
    passed: z.boolean(),
    second: z.number().min(0).nullable(),
    evidence: z.string().trim().min(1).max(1000),
  })),
  highlights: z.array(z.object({ second: z.number().min(0), text: z.string().trim().min(1).max(500) })).max(12),
  summary: z.string().trim().min(1).max(4000),
});

export function validateVideoAnalysis(value: unknown, requirementIds: string[], durationSec: number) {
  const result = videoAnalysisSchema.parse(value);
  const expected = new Set(requirementIds);
  const actual = new Set(result.requirements.map(({ requirementId }) => requirementId));
  if (result.requirements.length !== expected.size || actual.size !== expected.size ||
    [...actual].some((id) => !expected.has(id))) {
    throw new Error("Rezultatul nu acoperă exact cerințele din brief.");
  }
  if (result.requirements.some(({ passed, second }) => passed
    ? second === null || second > durationSec
    : second !== null) ||
    result.highlights.some(({ second }) => second > durationSec)) {
    throw new Error("Rezultatul conține secunde incompatibile cu clipul.");
  }
  const byId = new Map(result.requirements.map((requirement) => [requirement.requirementId, requirement]));
  return { ...result, requirements: requirementIds.map((id) => byId.get(id)!) };
}

export const messageDraftSchema = z.object({
  text: z.string().trim().min(1).max(4000),
});
