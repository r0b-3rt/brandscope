import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import { promisify } from "node:util";
import { z } from "zod";

export const VIDEO_BYTES_LIMIT = 200 * 1024 * 1024;
export const VIDEO_SECONDS_LIMIT = 180;

const execute = promisify(execFile);

// Demuxerul MOV/MP4 este selectat explicit, iar referințele externe sunt dezactivate.
const movInput = ["-protocol_whitelist", "file", "-f", "mov", "-enable_drefs", "0", "-use_absolute_path", "0"];
const probeSchema = z.object({
  format: z.object({
    duration: z.coerce.number().positive(),
    tags: z.object({ major_brand: z.string().optional() }).optional(),
  }),
  streams: z.array(z.object({
    codec_type: z.string(),
    disposition: z.object({ attached_pic: z.number().optional() }).optional(),
  })),
});

export class InvalidVideoError extends Error {}

export async function probeVideo(file: string) {
  try {
    const { stdout } = await execute("ffprobe", [
      "-v", "error", ...movInput, "-show_entries",
      "format=duration:format_tags=major_brand:stream=codec_type:stream_disposition=attached_pic", "-of", "json", file,
    ], { timeout: 15_000, maxBuffer: 128 * 1024 });
    const data = probeSchema.parse(JSON.parse(stdout));
    const brand = data.format.tags?.major_brand?.trim().toLowerCase();
    if (brand?.startsWith("3g") || brand === "mjp2" ||
      !data.streams.some(({ codec_type, disposition }) => codec_type === "video" && disposition?.attached_pic !== 1)) {
      throw new InvalidVideoError("Fișierul trebuie să conțină un clip MP4 sau MOV.");
    }
    const durationSec = data.format.duration;
    if (durationSec > VIDEO_SECONDS_LIMIT) throw new InvalidVideoError("Clipul poate dura cel mult 3 minute.");
    return { durationSec, extension: brand === "qt" ? "mov" as const : "mp4" as const };
  } catch (error) {
    if (error instanceof InvalidVideoError || (error as NodeJS.ErrnoException).code === "ENOENT") throw error;
    throw new InvalidVideoError("Fișierul nu poate fi citit ca video MP4 sau MOV.");
  }
}

export async function prepareVideo(input: string, output: string): Promise<void> {
  const scale = "scale='min(iw,if(gte(iw,ih),1280,720))':'min(ih,if(gte(iw,ih),720,1280))'" +
    ":force_original_aspect_ratio=decrease:force_divisible_by=2";
  await execute("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-nostdin", "-y", ...movInput, "-i", input,
    "-map", "0:V:0", "-map", "0:a:0?", "-map_metadata", "-1", "-map_chapters", "-1",
    "-vf", scale, "-t", String(VIDEO_SECONDS_LIMIT),
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "23",
    "-threads", "2", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", output,
  ], { timeout: 180_000, maxBuffer: 256 * 1024 });
}

export async function extractVideoFrame(video: string, second: number, output: string): Promise<boolean> {
  await execute("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-ss", String(second),
    ...movInput, "-i", video, "-map", "0:V:0", "-frames:v", "1", "-q:v", "3", "-update", "1", output,
  ], { timeout: 15_000, maxBuffer: 128 * 1024 });
  return (await stat(output).catch(() => null))?.isFile() ?? false;
}
