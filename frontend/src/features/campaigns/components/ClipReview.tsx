import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { useRef } from "react";
import type { CampaignDetail } from "@/features/sponsor/sponsor";
import { clock } from "@/features/campaigns/workspace";
import type { Submission } from "@/features/campaigns/workspace";

// Clipul și verificarea AI: fiecare cerință din contract, bifată sau nu, cu secunda (apeși și clipul sare acolo) și imaginea dovezii.
export default function ClipReview({ submission, requirements }: { submission: Submission; requirements: CampaignDetail["requirements"] }) {
    useI18n();
    const video = useRef<HTMLVideoElement>(null);
    const a = submission.analysis;
    const results = new Map(a?.requirements.map(r => [r.requirementId, r]));
    const passed = a?.requirements.filter(r => r.passed).length ?? 0;
    const seek = (s: number) => {
        if (!video.current) return;
        video.current.currentTime = s;
        void video.current.play().catch(() => undefined);
    };

    return (
        <div className="grid gap-4 md:grid-cols-[minmax(0,15rem)_1fr]">
            <video ref={video} src={submission.video.url} controls preload="metadata" playsInline className="aspect-[9/16] w-full rounded-2xl bg-midnight object-contain" />

            <div className="flex min-w-0 flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{tr("Verificarea AI", "AI check")}</p>
                    {a && a.source !== "TEMPLATE" ? (
                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${passed === requirements.length ? "bg-accent text-midnight" : "bg-paper/10"}`}>
                            {passed} {tr("din", "of")} {requirements.length} {tr("cerințe", "requirements")}
                        </span>
                    ) : null}
                </div>

                {!a || a.source === "TEMPLATE" ? (
                    <p className="rounded-2xl bg-paper/5 px-4 py-3 text-sm text-paper/70">{a?.error ?? tr("Analiza nu e disponibilă pentru acest clip. Brandul îl poate verifica manual.", "The analysis is not available for this clip. The brand can check it manually.")}</p>
                ) : (
                    <>
                        {a.summary && <p className="text-sm text-paper/70">{a.summary}</p>}
                        <ul className="flex flex-col gap-2">
                            {requirements.map(req => {
                                const r = results.get(req.id);
                                return (
                                    <li key={req.id} className={`flex gap-3 rounded-2xl px-3 py-2.5 ${r?.passed ? "bg-accent/10" : "bg-red-500/10"}`}>
                                        <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${r?.passed ? "bg-accent text-midnight" : "bg-red-400/80 text-midnight"}`}>
                                            {r?.passed ? "✓" : "✕"}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-medium">{req.text}</p>
                                            {r?.evidence && <p className="mt-0.5 text-xs text-paper/60">{r.evidence}</p>}
                                        </div>
                                        {r?.second != null && (
                                            <button type="button" onClick={() => seek(r.second!)} className="flex shrink-0 items-start gap-2" aria-label={tr(`Sari la ${clock(r.second)}`, `Jump to ${clock(r.second)}`)}>
                                                {r.frameUrl && <img src={r.frameUrl} alt="" className="h-12 w-8 rounded-md object-cover" loading="lazy" />}
                                                <span className="rounded-full bg-paper/10 px-2 py-1 text-xs font-semibold tabular-nums hover:bg-paper/20">▶ {clock(r.second)}</span>
                                            </button>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                        {a.source === "MOCK" && <p className="text-xs text-paper/40">{tr("Analiză de exemplu (mod demo).", "Sample analysis (demo mode).")}</p>}
                    </>
                )}
            </div>
        </div>
    );
}
