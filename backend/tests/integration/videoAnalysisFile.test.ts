import { Types } from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { processVideoAnalysis } from "../../src/jobs/processors/videoAnalysis.processor.js";
import { SubmissionModel } from "../../src/models/index.js";
import { connectTestDb, dropTestDb, mongoAvailable } from "../helpers/mongo.js";

const available = await mongoAvailable();

describe.runIf(available)("analiza clipului pe mai multe servere", () => {
  beforeAll(() => connectTestDb("video-file"));
  afterAll(dropTestDb);

  it("un server care nu are fișierul clipului nu îl preia și nu îl marchează eșuat", async () => {
    const submission = await SubmissionModel.create({
      campaignId: new Types.ObjectId(), creatorId: new Types.ObjectId(), platform: "TIKTOK", status: "UPLOADED",
      // fișierul e pe discul altui server (ex. producția), nu pe acesta
      video: { path: `videos/${new Types.ObjectId()}/original.mp4`, hash: "altundeva", durationSec: 12 },
    });
    await processVideoAnalysis(String(submission._id));
    const after = await SubmissionModel.findById(submission._id).lean();
    expect(after?.status).toBe("UPLOADED");
    expect(after?.analysis ?? null).toBeNull();
  });
});
