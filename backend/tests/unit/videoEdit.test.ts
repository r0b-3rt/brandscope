import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hasAudioStream, overlayFont, probeVideo, renderEdit } from "../../src/integrations/ffmpeg/video.js";
import { type VideoEditPlan, clampPlan } from "../../src/modules/ai/videoEdit.service.js";

const execute = promisify(execFile);
const ffmpegAvailable = await execute("ffmpeg", ["-version"]).then(() => true, () => false);

const neutral: VideoEditPlan = {
  keepSegments: [], speed: 1, textOverlays: [], color: { brightness: 0, contrast: 1, saturation: 1 },
  aspect: "original", audio: { mute: false, volume: 1 }, fadeIn: false, fadeOut: false, summary: "", notPossible: [],
};

describe("planul de editare primit de la AI", () => {
  it("aduce valorile în limite, ordonează și unește segmentele", () => {
    const plan = clampPlan({
      ...neutral,
      speed: 5,
      keepSegments: [{ start: 6, end: 20 }, { start: -2, end: 3 }, { start: 2.5, end: 4 }, { start: 5, end: 5.1 }],
      textOverlays: [{ text: "COD\u0007 BEACH20", start: 1, end: 99, position: "bottom", size: "large", color: "yellow", box: true }],
      color: { brightness: 2, contrast: 0, saturation: 9 },
      audio: { mute: false, volume: 7 },
    }, 10);
    expect(plan.speed).toBe(2);
    expect(plan.keepSegments).toEqual([{ start: 0, end: 4 }, { start: 6, end: 10 }]);
    expect(plan.textOverlays[0]).toMatchObject({ text: "COD BEACH20", start: 1, end: 10 });
    expect(plan.color).toEqual({ brightness: 0.3, contrast: 0.5, saturation: 2 });
    expect(plan.audio.volume).toBe(2);
  });

  it("un singur segment pe tot clipul înseamnă „fără tăieri”", () => {
    expect(clampPlan({ ...neutral, keepSegments: [{ start: 0, end: 10 }] }, 10).keepSegments).toEqual([]);
  });
});

describe.runIf(ffmpegAvailable)("randarea cu FFmpeg", () => {
  let directory = "";
  let input = "";
  beforeAll(async () => {
    directory = await mkdtemp(path.join(tmpdir(), "brandscope-edit-"));
    input = path.join(directory, "input.mp4");
    await execute("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-y",
      "-f", "lavfi", "-i", "testsrc=size=360x640:rate=30:duration=6",
      "-f", "lavfi", "-i", "sine=frequency=440:duration=6",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", input,
    ]);
  });
  afterAll(() => rm(directory, { recursive: true, force: true }));

  it("taie, accelerează, pune text, schimbă formatul și culorile", async () => {
    const output = path.join(directory, "edited.mp4");
    const plan = clampPlan({
      ...neutral,
      keepSegments: [{ start: 0, end: 2 }, { start: 4, end: 6 }],
      speed: 2,
      textOverlays: [{ text: "Cod: BEACH20\nReducere 20%", start: 0, end: 6, position: "bottom", size: "medium", color: "white", box: true }],
      color: { brightness: 0.05, contrast: 1.1, saturation: 1.2 },
      aspect: "1:1",
      fadeIn: true,
      fadeOut: true,
    }, 6);
    await renderEdit(input, output, plan, { durationSec: 6, hasAudio: await hasAudioStream(input), fontFile: await overlayFont(), workDir: directory });
    const { durationSec } = await probeVideo(output);
    expect(durationSec).toBeGreaterThan(1.7);
    expect(durationSec).toBeLessThan(2.4);
    const { stdout } = await execute("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", output]);
    expect(stdout.trim()).toBe("360,360");
    expect(await hasAudioStream(output)).toBe(true);
  });

  it("scoate sunetul când se cere", async () => {
    const output = path.join(directory, "muted.mp4");
    await renderEdit(input, output, clampPlan({ ...neutral, audio: { mute: true, volume: 1 } }, 6),
      { durationSec: 6, hasAudio: true, fontFile: null, workDir: directory });
    expect(await hasAudioStream(output)).toBe(false);
  });
});
