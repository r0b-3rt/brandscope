import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { useState } from "react";
import { errorMessage } from "@/shared/lib/api";
import { discardAiEdit, requestAiEdit } from "@/features/campaigns/workspace";
import type { Submission } from "@/features/campaigns/workspace";

// Brandul scrie ce vrea schimbat în clip; AI-ul (Claude) face un plan de editare, serverul îl aplică.
// Cererile se adună: fiecare pornește de la ultima versiune editată. La aprobare, versiunea editată devine clipul de postat.

const examples = () => [
    tr("Taie primele 2 secunde și pune codul BEACH20 jos, pe tot clipul", "Cut the first 2 seconds and put the code BEACH20 at the bottom for the whole clip"),
    tr("Fă clipul mai luminos și scoate partea de la 0:08 la 0:12", "Make the clip brighter and remove the part from 0:08 to 0:12"),
    tr("Adaugă „Link în bio” în ultimele 3 secunde și un fade la final", "Add “Link in bio” in the last 3 seconds and a fade at the end"),
];

export default function AiEditPanel({ submission, creatorName, onChange }: { submission: Submission; creatorName?: string | null; onChange: (s: Submission) => void }) {
    useI18n();
    const [prompt, setPrompt] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const edit = submission.aiEdit;
    const processing = edit?.status === "PROCESSING";

    const run = async (action: () => Promise<Submission>, clear = false) => {
        setBusy(true);
        setError("");
        try {
            onChange(await action());
            if (clear) setPrompt("");
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex flex-col gap-3 rounded-2xl border border-accent/30 bg-accent/5 p-4">
            <div>
                <p className="text-sm font-semibold">✦ {tr("Editează clipul cu AI", "Edit the clip with AI")}</p>
                <p className="text-xs text-paper/60">
                    {tr(
                        `Scrie ce nu-ți place și cum vrei să arate. AI-ul taie, accelerează, pune texte, schimbă culorile, formatul sau sunetul. Când aprobi, ${creatorName ?? "creatorul"} primește versiunea editată și o postează pe aceea.`,
                        `Write what you don't like and how it should look. The AI cuts, speeds up, adds text, changes colours, format or sound. When you approve, ${creatorName ?? "the creator"} gets the edited version and posts that one.`,
                    )}
                </p>
            </div>

            {edit?.url && (
                <div className="grid gap-4 md:grid-cols-[minmax(0,15rem)_1fr]">
                    <video key={edit.url} src={edit.url} controls preload="metadata" playsInline className="aspect-[9/16] w-full rounded-2xl bg-midnight object-contain" />
                    <div className="flex min-w-0 flex-col gap-2">
                        <span className="w-fit rounded-full bg-accent px-3 py-1 text-xs font-semibold text-midnight">{tr("Versiunea editată", "Edited version")}</span>
                        {edit.history.length > 0 && (
                            <ol className="flex flex-col gap-2">
                                {edit.history.map((h, i) => (
                                    <li key={`${h.at}-${i}`} className="rounded-2xl bg-paper/5 px-3 py-2 text-sm">
                                        <p className="text-xs text-paper/50">„{h.prompt}”</p>
                                        <p className="mt-0.5">{h.summary}</p>
                                    </li>
                                ))}
                            </ol>
                        )}
                        {edit.status === "READY" && edit.notPossible.length > 0 && (
                            <div className="rounded-2xl bg-red-500/10 px-3 py-2 text-xs text-red-200">
                                <p className="font-semibold">{tr("Ce nu a putut face AI-ul:", "What the AI could not do:")}</p>
                                <ul className="mt-1 list-disc pl-4">
                                    {edit.notPossible.map(item => <li key={item}>{item}</li>)}
                                </ul>
                            </div>
                        )}
                        <button
                            type="button"
                            disabled={busy || processing}
                            onClick={() => void run(() => discardAiEdit(submission.id))}
                            className="w-fit text-xs font-medium text-paper/60 underline decoration-dotted underline-offset-4 hover:text-paper disabled:opacity-50"
                        >
                            {tr("Renunță la editări (revino la clipul original)", "Discard the edits (back to the original clip)")}
                        </button>
                    </div>
                </div>
            )}

            {processing && (
                <div className="rounded-2xl bg-paper/5 px-4 py-3 text-sm text-paper/80">
                    <span className="inline-flex items-center gap-2">
                        <span className="size-2 animate-ping rounded-full bg-accent" />
                        {tr("AI-ul editează clipul după cererea ta. Durează de obicei 1–2 minute.", "The AI is editing the clip as you asked. It usually takes 1–2 minutes.")}
                    </span>
                    <p className="mt-1 text-xs text-paper/50">„{edit.prompt}”</p>
                </div>
            )}
            {edit?.status === "FAILED" && edit.error && <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-200">{edit.error}</p>}

            <form
                className="flex flex-col gap-2"
                onSubmit={e => {
                    e.preventDefault();
                    void run(() => requestAiEdit(submission.id, prompt.trim()), true);
                }}
            >
                <label htmlFor={`ai-edit-${submission.id}`} className="sr-only">
                    {tr("Ce vrei să schimbi în clip", "What you want to change in the clip")}
                </label>
                <textarea
                    id={`ai-edit-${submission.id}`}
                    value={prompt}
                    onChange={e => setPrompt(e.target.value)}
                    rows={3}
                    maxLength={2000}
                    disabled={processing}
                    placeholder={edit?.url ? tr("Altă modificare, peste versiunea editată…", "Another change, on top of the edited version…") : examples()[0]}
                    className="w-full rounded-2xl border border-paper/20 bg-paper/5 px-4 py-3 text-sm outline-none focus:border-accent disabled:opacity-50"
                />
                {!edit && (
                    <div className="flex flex-wrap gap-2">
                        {examples().map(ex => (
                            <button key={ex} type="button" onClick={() => setPrompt(ex)} className="rounded-full border border-paper/15 px-3 py-1 text-left text-xs text-paper/70 hover:border-accent">
                                {ex}
                            </button>
                        ))}
                    </div>
                )}
                <div className="flex justify-end">
                    <button type="submit" disabled={busy || processing || prompt.trim().length < 3} className="h-10 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90 disabled:opacity-50">
                        {processing ? tr("Se editează…", "Editing…") : busy ? tr("Se trimite…", "Sending…") : tr("Editează cu AI", "Edit with AI")}
                    </button>
                </div>
            </form>
            {error && <p className="text-sm text-red-300">{error}</p>}
        </div>
    );
}
