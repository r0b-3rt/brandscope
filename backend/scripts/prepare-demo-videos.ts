import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { DEMO_VIDEO_BRIEF } from "../src/db/seeds/data.js";
import { validateVideoAnalysis } from "../src/modules/ai/ai.schema.js";
import { writeAnalysis } from "../src/modules/ai/ai.service.js";
import { probeVideo } from "../src/integrations/ffmpeg/video.js";
import { storagePath, videoHash } from "../src/integrations/storage/storage.js";

const execute = promisify(execFile);

async function prepareDemoVideos() {
  const mockDirectory = storagePath("demo/mock");
  await mkdir(mockDirectory, { recursive: true, mode: 0o700 });
  const temp = await mkdtemp(path.join(mockDirectory, ".video-"));
  try {
    const voice = path.join(temp, "voice.wav");
    let hasVoice = true;
    try {
      await execute("espeak-ng", ["-v", "ro", "-w", voice, "Ne vedem la Cartofiseria!"], { timeout: 5000 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      hasVoice = false;
    }
    for (const withCode of [false, true]) {
      const file = withCode ? "v2.mp4" : "v1.mp4";
      const draft = path.join(temp, file);
      const graphic = [
        "drawbox=x=40:y=208:w=280:h=200:color=0xffebbc:t=fill",
        "drawbox=x=40:y=208:w=280:h=65:color=0xdd6939:t=fill",
        "drawtext=text=STAND DE FESTIVAL:x=(w-tw)/2:y=125:fontsize=22:fontcolor=white",
        "drawtext=text=CARTOFISERIA:x=(w-tw)/2:y=228:fontsize=25:fontcolor=white",
        "drawtext=text=Clip sintetic de test:x=(w-tw)/2:y=570:fontsize=19:fontcolor=white",
      ];
      if (withCode) {
        graphic.push("drawtext=text=Cod FINAL15:x=(w-tw)/2:y=328:fontsize=32:fontcolor=0x5e280f:enable='gte(t,3)'");
      }
      await execute("ffmpeg", [
        "-hide_banner", "-loglevel", "error", "-nostdin", "-y",
        "-f", "lavfi", "-i", "color=c=0x29354a:s=360x640:r=24:d=6",
        ...(hasVoice ? ["-i", voice, "-af", "adelay=500:all=1,apad", "-c:a", "aac"] : []),
        "-vf", graphic.join(","), "-t", "6", "-c:v", "libx264", "-pix_fmt", "yuv420p",
        "-threads", "2", "-movflags", "+faststart", draft,
      ], { timeout: 30_000, maxBuffer: 128 * 1024 });

      const { durationSec } = await probeVideo(draft);
      const analysis = validateVideoAnalysis({
        requirements: [
          { requirementId: "r1", passed: hasVoice, second: hasVoice ? 1 : null,
            evidence: hasVoice ? "Vocea sintetică spune numele Cartofiseria." : "Clipul sintetic este fără voce." },
          { requirementId: "r2", passed: true, second: 2, evidence: "Apare o ilustrație a standului Cartofiseria." },
          { requirementId: "r3", passed: withCode, second: withCode ? 3.5 : null,
            evidence: withCode ? "Textul de pe ecran arată Cod FINAL15." : "Codul FINAL15 lipsește din clipul sintetic." },
        ],
        highlights: [{ second: 2, text: "Ilustrația standului Cartofiseria." }],
        summary: withCode ? "Exemplul include codul FINAL15." : "Exemplul nu afișează codul FINAL15.",
      }, DEMO_VIDEO_BRIEF.map(({ id }) => id), durationSec);
      await writeAnalysis("mock", await videoHash(draft), DEMO_VIDEO_BRIEF, analysis);
      await rename(draft, path.join(mockDirectory, file));
      console.log(path.join(mockDirectory, file));
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

prepareDemoVideos().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Clipurile de test nu au putut fi generate.");
  process.exitCode = 1;
});
