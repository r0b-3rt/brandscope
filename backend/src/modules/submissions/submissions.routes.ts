import { mkdir, rm } from "node:fs/promises";
import type { Request, Response } from "express";
import { Router } from "express";
import multer from "multer";
import { redisEnabled } from "../../config/redis.js";
import { AppError } from "../../core/errors/AppError.js";
import { ErrorCode } from "../../core/errors/errorCodes.js";
import { badRequest, notFound, serviceUnavailable, validationError } from "../../core/errors/httpErrors.js";
import { getAuth } from "../../core/middleware/authorize.js";
import { validate, zodDetails } from "../../core/middleware/validate.js";
import { sendData } from "../../core/utils/apiResponse.js";
import { VIDEO_BYTES_LIMIT } from "../../integrations/ffmpeg/video.js";
import { storagePath } from "../../integrations/storage/storage.js";
import { campaignParamsSchema } from "../campaigns/campaigns.schema.js";
import type { CampaignParams } from "../campaigns/campaigns.types.js";
import { aiEditSchema, approveSubmissionSchema, postSubmissionSchema, requestChangesSchema, uploadVideoSchema, videoFrameParamsSchema } from "./submissions.schema.js";
import { ownSubmission, requireUploadCampaign, submissionData, uploadVideo } from "./submissions.service.js";

import { decideSubmission, markSubmissionPosted, sendSubmission, sponsorSubmission } from "./submissionReview.service.js";
import { discardAiEdit, requestAiEdit } from "../ai/videoEdit.service.js";

export const submissionRouter = Router();
export const sponsorSubmissionRouter = Router();

const videoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, done) => {
      const directory = storagePath("tmp");
      void mkdir(directory, { recursive: true, mode: 0o700 }).then(
        () => done(null, directory), (error: Error) => done(error, directory),
      );
    },
  }),
  limits: { fileSize: VIDEO_BYTES_LIMIT + 1, files: 1, fields: 2, fieldSize: 64, parts: 4 },
}).single("video");

function readMultipart(req: Request, res: Response): Promise<void> {
  if (!req.is("multipart/form-data")) throw badRequest("Trimite clipul ca multipart/form-data în câmpul video.");
  return new Promise((resolve, reject) => {
    videoUpload(req, res, (error?: unknown) => {
      if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
        reject(new AppError(413, ErrorCode.PAYLOAD_TOO_LARGE, "Clipul poate avea cel mult 200 MiB."));
      } else if (error) {
        const systemError = (error as NodeJS.ErrnoException).code;
        reject(systemError && !String(systemError).startsWith("LIMIT_")
          ? error : badRequest("Trimite un singur video, platforma și opțional numărul locului."));
      } else {
        resolve();
      }
    });
  });
}

submissionRouter.post("/campaigns/:id/submissions", validate({ params: campaignParamsSchema }), async (req, res) => {
  const creatorId = getAuth(req).organizationId;
  const { id } = res.locals.params as CampaignParams;
  const campaign = await requireUploadCampaign(id, creatorId);
  if (!redisEnabled) throw serviceUnavailable("Procesarea video cere o conexiune Redis configurată.");

  try {
    await readMultipart(req, res);
    if (!req.file || req.file.size === 0) throw badRequest("Alege un clip video MP4 sau MOV.");
    if (req.file.size > VIDEO_BYTES_LIMIT) {
      throw new AppError(413, ErrorCode.PAYLOAD_TOO_LARGE, "Clipul poate avea cel mult 200 MiB.");
    }
    const input = uploadVideoSchema.safeParse(req.body);
    if (!input.success) throw validationError(zodDetails(input.error));
    const submission = await uploadVideo(campaign, creatorId, input.data, req.file);
    sendData(res, submissionData(submission), 202);
  } finally {
    if (req.file) await rm(req.file.path, { force: true });
  }
});

submissionRouter.post("/submissions/:id/send", validate({ params: campaignParamsSchema }), async (req, res) => {
  const { id } = res.locals.params as CampaignParams;
  sendData(res, submissionData(await sendSubmission(id, getAuth(req).organizationId)));
});

submissionRouter.post("/submissions/:id/posted", validate({ params: campaignParamsSchema, body: postSubmissionSchema }), async (req, res) => {
  const { id } = res.locals.params as CampaignParams;
  sendData(res, submissionData(await markSubmissionPosted(id, getAuth(req).organizationId, req.body)));
});

sponsorSubmissionRouter.post("/submissions/:id/approve", validate({ params: campaignParamsSchema, body: approveSubmissionSchema }), async (req, res) => {
  const { id } = res.locals.params as CampaignParams;
  const submission = await decideSubmission(id, getAuth(req).organizationId, "APPROVED", req.body.message);
  sendData(res, submissionData(submission, "sponsor"));
});

sponsorSubmissionRouter.post("/submissions/:id/request-changes", validate({ params: campaignParamsSchema, body: requestChangesSchema }), async (req, res) => {
  const { id } = res.locals.params as CampaignParams;
  const submission = await decideSubmission(id, getAuth(req).organizationId, "CHANGES_REQUESTED", req.body.message);
  sendData(res, submissionData(submission, "sponsor"));
});

// Brandul descrie în cuvinte ce vrea schimbat; Claude scrie planul de editare, FFmpeg îl aplică (în fundal).
sponsorSubmissionRouter.post("/submissions/:id/ai-edit", validate({ params: campaignParamsSchema, body: aiEditSchema }), async (req, res) => {
  const { id } = res.locals.params as CampaignParams;
  sendData(res, submissionData(await requestAiEdit(id, getAuth(req).organizationId, req.body.prompt), "sponsor"), 202);
});

sponsorSubmissionRouter.delete("/submissions/:id/ai-edit", validate({ params: campaignParamsSchema }), async (req, res) => {
  const { id } = res.locals.params as CampaignParams;
  sendData(res, submissionData(await discardAiEdit(id, getAuth(req).organizationId), "sponsor"));
});

for (const audience of ["influencer", "sponsor"] as const) {
  const router = audience === "sponsor" ? sponsorSubmissionRouter : submissionRouter;
  const load = audience === "sponsor"
    ? async (id: string, orgId: string) => (await sponsorSubmission(id, orgId)).submission
    : ownSubmission;

  router.get("/submissions/:id", validate({ params: campaignParamsSchema }), async (req, res) => {
    const { id } = res.locals.params as CampaignParams;
    sendData(res, submissionData(await load(id, getAuth(req).organizationId), audience));
  });

  router.get("/submissions/:id/video", validate({ params: campaignParamsSchema }), async (req, res, next) => {
    const { id } = res.locals.params as CampaignParams;
    const { video } = await load(id, getAuth(req).organizationId);
    sendMedia(res, video.previewPath ?? video.path, next);
  });

  router.get("/submissions/:id/edited-video", validate({ params: campaignParamsSchema }), async (req, res, next) => {
    const { id } = res.locals.params as CampaignParams;
    const submission = await load(id, getAuth(req).organizationId);
    const visible = audience === "sponsor" || ["APPROVED", "POSTED"].includes(submission.status);
    if (!visible || !submission.aiEdit?.path) throw notFound("Clipul editat nu este disponibil.");
    sendMedia(res, submission.aiEdit.path, next);
  });

  // Descarcă clipul de postat: versiunea editată aprobată, altfel originalul urcat de influencer.
  router.get("/submissions/:id/final-video", validate({ params: campaignParamsSchema }), async (req, res, next) => {
    const { id } = res.locals.params as CampaignParams;
    const submission = await load(id, getAuth(req).organizationId);
    if (!["APPROVED", "POSTED"].includes(submission.status)) throw notFound("Clipul final apare după aprobarea brandului.");
    const file = submission.aiEdit?.path ?? submission.video.path;
    const extension = file.split(".").at(-1) ?? "mp4";
    sendMedia(res, file, next, `brandscope-${submission.platform.toLowerCase()}-clip${submission.slotNumber ?? 1}-v${submission.version}.${extension}`);
  });

  router.get("/submissions/:id/frames/:requirementId", validate({ params: videoFrameParamsSchema }), async (req, res, next) => {
    const { id, requirementId } = res.locals.params as CampaignParams & { requirementId: string };
    const submission = await load(id, getAuth(req).organizationId);
    const frame = submission.analysis?.requirements.find((item) => item.requirementId === requirementId)?.framePath;
    if (!frame) throw notFound("Cadrul video nu este disponibil.");
    sendMedia(res, frame, next);
  });
}

export function sendMedia(res: Response, file: string, next: (error?: unknown) => void, downloadName?: string) {
  if (downloadName) res.attachment(downloadName);
  res.sendFile(storagePath(file), { cacheControl: false, headers: { "Cache-Control": "private, no-store" } },
    (error?: NodeJS.ErrnoException & { status?: number }) => {
      if (!error) return;
      if (res.destroyed || error.code === "ECONNABORTED") return;
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (error.status === 416) return next(new AppError(416, ErrorCode.BAD_REQUEST, "Intervalul video nu este disponibil."));
      if (error.code === "ENOENT" || error.status === 404) return next(notFound("Fișierul nu este disponibil."));
      next(error);
    },
  );
}
