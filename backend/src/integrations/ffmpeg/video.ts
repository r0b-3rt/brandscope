import { execFile } from "node:child_process";
import { readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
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

/** Are clipul o pistă de sunet? */
export async function hasAudioStream(file: string): Promise<boolean> {
  const { stdout } = await execute("ffprobe", [
    "-v", "error", ...movInput, "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file,
  ], { timeout: 15_000, maxBuffer: 64 * 1024 });
  return stdout.trim().length > 0;
}

/**
 * Cadre JPEG pentru AI (Claude vede imagini, nu video): cel mult `maxFrames`, la intervale egale,
 * micșorate la 512 px pe latura mică. Întoarce secunda aproximativă a fiecărui cadru.
 */
export async function extractFrames(video: string, durationSec: number, directory: string, maxFrames = 48) {
  const interval = Math.max(1, Math.ceil(durationSec / maxFrames));
  await execute("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-nostdin", "-y", ...movInput, "-i", video, "-map", "0:V:0",
    "-vf", `fps=1/${interval},scale='if(gte(iw,ih),-2,512)':'if(gte(iw,ih),512,-2)'`,
    "-frames:v", String(maxFrames), "-q:v", "5", path.join(directory, "frame-%03d.jpg"),
  ], { timeout: 120_000, maxBuffer: 256 * 1024 });
  const files = (await readdir(directory)).filter((name) => /^frame-\d{3}\.jpg$/.test(name)).sort();
  return files.map((name, index) => ({
    second: Math.min(index * interval, Math.max(0, Math.floor(durationSec * 10) / 10)),
    file: path.join(directory, name),
  }));
}

const FONT_CANDIDATES = [
  "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/dejavu-sans-fonts/DejaVuSans-Bold.ttf",
  "/usr/share/fonts/google-noto/NotoSans-Bold.ttf",
  "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
  "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
  "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
];
let fontCache: Promise<string | null> | null = null;

/** Un font TrueType cu diacritice românești, pentru textele puse peste clip. */
export function overlayFont(): Promise<string | null> {
  fontCache ??= (async () => {
    for (const file of FONT_CANDIDATES) if ((await stat(file).catch(() => null))?.isFile()) return file;
    const found = await execute("fc-match", ["-f", "%{file}", "sans:bold"], { timeout: 5000 })
      .then(({ stdout }) => stdout.trim()).catch(() => "");
    return found && /\.(ttf|otf)$/i.test(found) ? found : null;
  })();
  return fontCache;
}

export interface RenderEditPlan {
  keepSegments: { start: number; end: number }[];
  speed: number;
  textOverlays: { text: string; start: number; end: number; position: "top" | "center" | "bottom"; size: "small" | "medium" | "large"; color: string; box: boolean }[];
  color: { brightness: number; contrast: number; saturation: number };
  aspect: "original" | "9:16" | "1:1" | "16:9" | "4:5";
  audio: { mute: boolean; volume: number };
  fadeIn: boolean;
  fadeOut: boolean;
}

const ASPECTS: Record<Exclude<RenderEditPlan["aspect"], "original">, number> = {
  "9:16": 9 / 16, "1:1": 1, "16:9": 16 / 9, "4:5": 4 / 5,
};
const FONT_SIZE = { small: 28, medium: 20, large: 14 } as const; // înălțimea cadrului împărțită la
const Y_POSITION = { top: "h*0.08", center: "(h-text_h)/2", bottom: "h*0.80-text_h" } as const;

/** Calea pentru filtrele FFmpeg: între ghilimele simple, cu `\` și `:` scăpate. */
const filterPath = (file: string) => `'${file.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "")}'`;
const n = (value: number) => Number(value.toFixed(3)).toString();

/**
 * Aplică planul de editare (deja validat și limitat) cu FFmpeg.
 * Ordinea: culoare → decupaj → texte (pe timpul clipului primit) → tăieri → viteză → fade.
 */
export async function renderEdit(
  input: string, output: string, plan: RenderEditPlan,
  options: { durationSec: number; hasAudio: boolean; fontFile: string | null; workDir: string },
): Promise<void> {
  const segments = plan.keepSegments.length ? plan.keepSegments : [{ start: 0, end: options.durationSec }];
  const keepExpr = segments.map(({ start, end }) => `between(t,${n(start)},${n(end)})`).join("+");
  const outDuration = segments.reduce((sum, { start, end }) => sum + (end - start), 0) / plan.speed;
  const fade = Math.min(0.5, outDuration / 4);

  const video: string[] = ["fps=30"];
  const { brightness, contrast, saturation } = plan.color;
  if (brightness !== 0 || contrast !== 1 || saturation !== 1) {
    video.push(`eq=brightness=${n(brightness)}:contrast=${n(contrast)}:saturation=${n(saturation)}`);
  }
  if (plan.aspect !== "original") {
    const ratio = n(ASPECTS[plan.aspect]);
    video.push(`crop='min(iw,ih*${ratio})':'min(ih,iw/${ratio})'`);
  }
  if (options.fontFile) {
    for (const [index, overlay] of plan.textOverlays.entries()) {
      const textFile = path.join(options.workDir, `text-${index}.txt`);
      await writeFile(textFile, overlay.text, { mode: 0o600 });
      video.push([
        `drawtext=fontfile=${filterPath(options.fontFile)}`, `textfile=${filterPath(textFile)}`,
        `fontsize=h/${FONT_SIZE[overlay.size]}`, `fontcolor=${overlay.color}`, "line_spacing=8", "expansion=none",
        "x=(w-text_w)/2", `y=${Y_POSITION[overlay.position]}`,
        ...(overlay.box ? ["box=1", "boxcolor=black@0.55", "boxborderw=18"] : ["borderw=3", "bordercolor=black@0.8"]),
        `enable='between(t,${n(overlay.start)},${n(overlay.end)})'`,
      ].join(":"));
    }
  }
  video.push(`select='${keepExpr}'`, "setpts=N/FRAME_RATE/TB");
  if (plan.speed !== 1) video.push(`setpts=PTS/${n(plan.speed)}`);
  if (plan.fadeIn) video.push(`fade=t=in:st=0:d=${n(fade)}`);
  if (plan.fadeOut) video.push(`fade=t=out:st=${n(Math.max(0, outDuration - fade))}:d=${n(fade)}`);
  video.push("scale=trunc(iw/2)*2:trunc(ih/2)*2", "format=yuv420p");

  const withAudio = options.hasAudio && !plan.audio.mute;
  const audio: string[] = [`aselect='${keepExpr}'`, "asetpts=N/SR/TB"];
  if (plan.audio.volume !== 1) audio.push(`volume=${n(plan.audio.volume)}`);
  if (plan.speed !== 1) audio.push(`atempo=${n(plan.speed)}`);
  if (plan.fadeIn) audio.push(`afade=t=in:st=0:d=${n(fade)}`);
  if (plan.fadeOut) audio.push(`afade=t=out:st=${n(Math.max(0, outDuration - fade))}:d=${n(fade)}`);

  await execute("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-nostdin", "-y", ...movInput, "-i", input,
    "-map", "0:V:0", ...(withAudio ? ["-map", "0:a:0"] : []), "-map_metadata", "-1",
    "-vf", video.join(","), ...(withAudio ? ["-af", audio.join(","), "-c:a", "aac", "-b:a", "128k"] : ["-an"]),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-threads", "2", "-movflags", "+faststart", output,
  ], { timeout: 300_000, maxBuffer: 512 * 1024 });
}
