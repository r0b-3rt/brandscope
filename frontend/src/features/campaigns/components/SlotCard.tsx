import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { errorMessage } from "@/shared/lib/api";
import { formatDayLong, formatNumber, formatScore } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import type { Platform } from "@/features/influencer/influencer";
import type { CampaignDetail } from "@/features/sponsor/sponsor";
import {
    approveClip, draftFeedback, generateReport, getDataMode, getSubmission, markPosted, reportPdfUrl, reportTitle, requestChanges, sendClip, uploadClip,
} from "@/features/campaigns/workspace";
import type { Horizon, ReportSummary, Role, Submission } from "@/features/campaigns/workspace";
import Card from "@/shared/components/Card";
import AiEditPanel from "./AiEditPanel";
import ClipReview from "./ClipReview";

// Un clip din contract (o platformă, un loc). Arată starea și pasul următor, diferit pentru influencer și brand:
// urcare → verificare AI → trimis la brand → aprobat sau cu modificări cerute → postat (link) → rapoarte.

const steps = (): Record<string, { label: string; cls: string }> => ({
    EMPTY: { label: tr("De urcat", "To upload"), cls: "border border-dashed border-paper/30 text-paper/70" },
    UPLOADED: { label: tr("Se verifică", "Being checked"), cls: "bg-paper/10" },
    ANALYZING: { label: tr("Se verifică", "Being checked"), cls: "bg-paper/10" },
    ANALYZED: { label: tr("Verificat de AI", "Checked by AI"), cls: "bg-paper/10" },
    ANALYSIS_FAILED: { label: tr("Verificare manuală", "Manual check"), cls: "bg-paper/10" },
    SENT: { label: tr("La brand", "With the brand"), cls: "bg-paper text-midnight" },
    CHANGES_REQUESTED: { label: tr("Modificări cerute", "Changes requested"), cls: "bg-red-500/15 text-red-300" },
    APPROVED: { label: tr("Aprobat", "Approved"), cls: "bg-accent/15 text-accent" },
    POSTED: { label: tr("Postat", "Posted"), cls: "bg-accent text-midnight" },
});

const btn = "h-10 rounded-full px-5 text-sm font-semibold transition-opacity disabled:opacity-50";
const primary = `${btn} bg-accent text-midnight hover:opacity-90`;
const secondary = `${btn} border border-paper/20 font-medium hover:border-accent`;

function Note({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "warn" | "ok" }) {
    const cls = tone === "warn" ? "bg-red-500/10 text-red-200" : tone === "ok" ? "bg-accent/10 text-paper" : "bg-paper/5 text-paper/80";
    return <div className={`rounded-2xl px-4 py-3 text-sm ${cls}`}>{children}</div>;
}

function UploadBox({ campaignId, platform, slotNumber, label, onUploaded }: { campaignId: string; platform: Platform; slotNumber: number; label: string; onUploaded: (s: Submission) => void }) {
    useI18n();
    const input = useRef<HTMLInputElement>(null);
    const [progress, setProgress] = useState<number | null>(null);
    const [error, setError] = useState("");
    const [over, setOver] = useState(false);

    const upload = async (file: File | undefined) => {
        if (!file) return;
        setError("");
        setProgress(0);
        try {
            onUploaded(await uploadClip(campaignId, platform, slotNumber, file, setProgress));
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setProgress(null);
            if (input.current) input.current.value = "";
        }
    };

    return (
        <div
            onDragOver={e => {
                e.preventDefault();
                setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={e => {
                e.preventDefault();
                setOver(false);
                void upload(e.dataTransfer.files[0]);
            }}
            className={`flex flex-col items-center gap-3 rounded-2xl border border-dashed p-6 text-center transition-colors ${over ? "border-accent bg-accent/5" : "border-paper/25"}`}
        >
            <input ref={input} type="file" accept="video/mp4,video/quicktime,.mp4,.mov" className="hidden" onChange={e => void upload(e.target.files?.[0])} />
            {progress !== null ? (
                <div className="flex w-full max-w-xs flex-col gap-2">
                    <p className="text-sm font-medium">{tr("Se urcă clipul…", "Uploading the clip…")} {Math.round(progress * 100)}%</p>
                    <div className="h-2 overflow-hidden rounded-full bg-paper/10">
                        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress * 100}%` }} />
                    </div>
                </div>
            ) : (
                <>
                    <p className="text-sm font-semibold">{label}</p>
                    <p className="text-xs text-paper/50">{tr("Trage fișierul aici sau alege-l. MP4 sau MOV, maximum 3 minute și 200 MB. AI-ul îl verifică față de cerințele din contract.", "Drag the file here or choose it. MP4 or MOV, up to 3 minutes and 200 MB. The AI checks it against the requirements in the agreement.")}</p>
                    <button type="button" onClick={() => input.current?.click()} className={primary}>
                        {tr("Alege clipul", "Choose the clip")}
                    </button>
                </>
            )}
            {error && <p className="text-sm text-red-300">{error}</p>}
        </div>
    );
}

// modul demo (fără date reale de la platforme): o singură întrebare pe pagină
let dataModeCache: Promise<string> | null = null;
const dataMode = () => (dataModeCache ??= getDataMode().catch(() => "live"));

const horizons = (): { value: Horizon; label: string; hint: string }[] => [
    { value: "24H", label: tr("La 24 de ore", "At 24 hours"), hint: tr("Cum arată postarea după o zi", "How the post looks after one day") },
    { value: "7D", label: tr("La 7 zile", "At 7 days"), hint: tr("Raportul final, după o săptămână", "The final report, after one week") },
    { value: "NOW", label: tr("Acum", "Now"), hint: tr("Cifrele de până acum. Dacă postarea e de câteva minute, sunt aproape 0.", "The figures so far. If the post is only a few minutes old, they are close to 0.") },
];

function Reports({ role, reports, campaignId, submissionId, onCreated }: { role: Role; reports: ReportSummary[]; campaignId: string; submissionId: string; onCreated: () => void }) {
    useI18n();
    const navigate = useNavigate();
    const [busy, setBusy] = useState<Horizon | null>(null);
    const [open, setOpen] = useState(false);
    const [error, setError] = useState("");
    const [demo, setDemo] = useState(false);
    useEffect(() => {
        if (role === "BRAND") void dataMode().then(m => setDemo(m === "mock"));
    }, [role]);

    // generează și deschide direct raportul (pagina așteaptă cât se generează)
    const create = async (horizon: Horizon) => {
        setBusy(horizon);
        setError("");
        try {
            const report = await generateReport(campaignId, submissionId, horizon);
            onCreated();
            navigate(`/cont/rapoarte/${report.id}`);
        } catch (e) {
            setError(errorMessage(e));
            setBusy(null);
        }
    };

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold">{tr("Rapoarte", "Reports")}</p>
                {role === "BRAND" && (
                    <button
                        type="button"
                        disabled={busy !== null}
                        aria-expanded={open}
                        onClick={() => setOpen(v => !v)}
                        className={primary}
                    >
                        {busy ? tr("Se generează…", "Generating…") : tr("Generează raport", "Generate report")}
                    </button>
                )}
            </div>
            {role === "BRAND" && open && (
                <div className="flex flex-col gap-3 rounded-2xl border border-paper/15 p-4">
                    <p className="text-sm font-semibold">{tr("Pentru ce moment vrei raportul?", "For which moment do you want the report?")}</p>
                    <div className="grid gap-2 sm:grid-cols-3">
                        {horizons().map(h => (
                            <button
                                key={h.value}
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void create(h.value)}
                                className="flex flex-col items-start gap-1 rounded-2xl border border-paper/20 px-4 py-3 text-left transition-colors hover:border-accent hover:bg-accent/5 disabled:opacity-50"
                            >
                                <span className="text-base font-semibold">{busy === h.value ? tr("Se generează…", "Generating…") : h.label}</span>
                                <span className="text-xs text-paper/60">{h.hint}</span>
                            </button>
                        ))}
                    </div>
                    {demo && <p className="text-xs text-paper/50">{tr("Contul nu e conectat la platformă, așa că cifrele vin din scenariul simulat al acestei postări.", "The account is not connected to the platform, so the figures come from this post's simulated scenario.")}</p>}
                </div>
            )}
            {reports.length === 0 ? (
                <p className="text-sm text-paper/50">{tr("Rapoartele apar automat la 24 de ore și la 7 zile după postare.", "Reports appear automatically at 24 hours and at 7 days after posting.")}</p>
            ) : (
                <ul className="flex flex-col divide-y divide-paper/10">
                    {reports.map(r => (
                        <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                            <div>
                                <p className="text-sm font-medium">
                                    {r.status === "READY" ? (
                                        <Link to={`/cont/rapoarte/${r.id}`} className="underline decoration-paper/30 underline-offset-4 hover:decoration-accent">
                                            {reportTitle(r)}
                                        </Link>
                                    ) : (
                                        reportTitle(r)
                                    )}
                                    {r.highlights?.scenario && <span className="ml-2 rounded-full bg-paper/10 px-2 py-0.5 text-xs font-normal text-paper/70">{r.highlights.scenario}</span>}
                                </p>
                                <p className="text-xs text-paper/50">
                                    {r.status === "READY"
                                        ? [
                                              r.highlights?.views != null && `${formatNumber(r.highlights.views)} ${tr("vizualizări", "views")}`,
                                              r.highlights?.engagementRate != null && `engagement ${(r.highlights.engagementRate * 100).toFixed(1).replace(".", tr(",", "."))}%`,
                                              r.highlights?.adsLabel && `${r.highlights.adsLabel} ${tr("față de reclame", "versus ads")}`,
                                              r.highlights?.source && r.highlights.source !== "REAL" && !r.highlights.scenario && tr("date de exemplu", "sample data"),
                                          ]
                                              .filter(Boolean)
                                              .join(" · ")
                                        : r.status === "FAILED"
                                          ? (r.error ?? tr("Raportul nu a putut fi generat.", "The report could not be generated."))
                                          : r.scheduledFor && new Date(r.scheduledFor) > new Date()
                                            ? tr(`Programat pe ${formatDayLong(r.scheduledFor)}`, `Scheduled for ${formatDayLong(r.scheduledFor)}`)
                                            : tr("Se generează…", "Generating…")}
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                {r.score != null && (
                                    <span className="font-heading text-xl font-extrabold">
                                        {formatScore(r.score)}
                                        <span className="text-sm text-paper/40">/10</span>
                                    </span>
                                )}
                                {r.status === "READY" && (
                                    <Link to={`/cont/rapoarte/${r.id}`} className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-midnight hover:opacity-90">
                                        {tr("Vezi raportul", "View the report")}
                                    </Link>
                                )}
                                {role === "BRAND" && r.status === "READY" && (
                                    <a href={reportPdfUrl(r.id)} className="rounded-full border border-paper/20 px-3 py-1.5 text-xs font-medium hover:border-accent">
                                        PDF
                                    </a>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {error && <p className="text-sm text-red-300">{error}</p>}
        </div>
    );
}

export default function SlotCard({ role, campaign, platform, slotNumber, videoId, creatorName, reports, onChanged }: {
    role: Role;
    campaign: CampaignDetail;
    platform: Platform;
    slotNumber: number;
    videoId: string | null;
    creatorName?: string | null;
    reports: ReportSummary[];
    onChanged: () => void;
}) {
    useI18n();
    const STEP = steps();
    const [submission, setSubmission] = useState<Submission | null>(null);
    const [loading, setLoading] = useState(!!videoId);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [link, setLink] = useState("");
    const [reupload, setReupload] = useState(false);
    const active = campaign.status === "ACTIVE";

    const load = useCallback(async (id: string) => {
        try {
            setSubmission(await getSubmission(role, id));
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setLoading(false);
        }
    }, [role]);

    useEffect(() => {
        if (videoId) void load(videoId);
    }, [videoId, load]);

    // cât AI-ul verifică sau editează clipul, întrebăm din 3 în 3 secunde
    useEffect(() => {
        if (!submission || (!["UPLOADED", "ANALYZING"].includes(submission.status) && submission.aiEdit?.status !== "PROCESSING")) return;
        const t = window.setTimeout(() => void load(submission.id), 3000);
        return () => window.clearTimeout(t);
    }, [submission, load]);

    const run = async (action: () => Promise<Submission>) => {
        setBusy(true);
        setError("");
        try {
            setSubmission(await action());
            setMessage("");
            onChanged();
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    const writeWithAi = async () => {
        if (!submission) return;
        setBusy(true);
        try {
            setMessage((await draftFeedback(submission.id)).text);
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    const status = submission?.status ?? "EMPTY";
    const step = STEP[status] ?? STEP.EMPTY;
    const posted = submission?.postLinks[0];
    const mine = reports.filter(r => r.submissionId === submission?.id);
    const uploaded = (s: Submission) => {
        setSubmission(s);
        setReupload(false);
        onChanged();
    };

    return (
        <Card className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-base font-semibold">
                        {PLATFORM_LABEL[platform]} · {tr("clipul", "clip")} {slotNumber}
                    </p>
                    <p className="text-xs text-paper/50">
                        {creatorName ? `${creatorName} · ` : ""}
                        {submission ? tr(`versiunea ${submission.version}`, `version ${submission.version}`) : tr("încă nimic urcat", "nothing uploaded yet")}
                    </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${step.cls}`}>{step.label}</span>
            </div>

            {loading && <div className="h-40 animate-pulse rounded-2xl bg-paper/5" />}

            {/* nimic urcat încă */}
            {!loading && !submission &&
                (role === "CREATOR" ? (
                    active ? (
                        <UploadBox campaignId={campaign.id} platform={platform} slotNumber={slotNumber} label={tr("Urcă clipul pentru verificare", "Upload the clip for checking")} onUploaded={uploaded} />
                    ) : (
                        <Note>{tr("Campania nu mai este activă.", "The campaign is no longer active.")}</Note>
                    )
                ) : (
                    <Note>{tr(`${creatorName ?? "Creatorul"} nu a trimis încă acest clip.`, `${creatorName ?? "The creator"} has not sent this clip yet.`)}</Note>
                ))}

            {submission && ["UPLOADED", "ANALYZING"].includes(status) && (
                <Note>
                    <span className="inline-flex items-center gap-2">
                        <span className="size-2 animate-ping rounded-full bg-accent" /> {tr("AI-ul verifică clipul față de cerințele din contract. Durează de obicei sub un minut.", "The AI is checking the clip against the requirements in the agreement. It usually takes under a minute.")}
                    </span>
                </Note>
            )}

            {submission && !["UPLOADED", "ANALYZING"].includes(status) && (
                <>
                    {submission.sponsorDecision && status !== "POSTED" && (
                        <Note tone={submission.sponsorDecision.decision === "APPROVED" ? "ok" : "warn"}>
                            <strong>{submission.sponsorDecision.decision === "APPROVED" ? tr("Brandul a aprobat clipul.", "The brand approved the clip.") : tr("Brandul cere modificări:", "The brand requests changes:")}</strong>{" "}
                            {submission.sponsorDecision.message}
                        </Note>
                    )}
                    {status !== "POSTED" && <ClipReview submission={submission} requirements={campaign.requirements} />}
                </>
            )}

            {/* pasul următor */}
            {submission && role === "CREATOR" && active && (
                <>
                    {(status === "ANALYZED" || status === "ANALYSIS_FAILED") && (
                        <div className="flex flex-wrap justify-end gap-3">
                            <button type="button" disabled={busy} onClick={() => setReupload(v => !v)} className={secondary}>
                                {tr("Urcă altă versiune", "Upload another version")}
                            </button>
                            <button type="button" disabled={busy} onClick={() => void run(() => sendClip(submission.id))} className={primary}>
                                {busy ? tr("Se trimite…", "Sending…") : tr("Trimite la brand", "Send to the brand")}
                            </button>
                        </div>
                    )}
                    {status === "SENT" && <Note>{tr(`Clipul e la ${campaign.brandName}. Primești răspunsul aici și pe email.`, `The clip is with ${campaign.brandName}. You will get the reply here and by email.`)}</Note>}
                    {(status === "CHANGES_REQUESTED" || reupload) && (
                        <UploadBox campaignId={campaign.id} platform={platform} slotNumber={slotNumber} label={tr(`Urcă versiunea ${submission.version + 1}`, `Upload version ${submission.version + 1}`)} onUploaded={uploaded} />
                    )}
                    {status === "APPROVED" && submission.finalVideo && (
                        <div className="flex flex-col gap-3 rounded-2xl border border-accent/30 bg-accent/5 p-4">
                            <p className="text-sm font-semibold">
                                {submission.finalVideo.edited
                                    ? tr(`${campaign.brandName} a editat clipul cu AI. Postează această versiune:`, `${campaign.brandName} edited the clip with AI. Post this version:`)
                                    : tr("Clipul aprobat, gata de postat:", "The approved clip, ready to post:")}
                            </p>
                            {submission.finalVideo.edited && submission.aiEdit?.url && (
                                <div className="grid gap-4 md:grid-cols-[minmax(0,15rem)_1fr]">
                                    <video src={submission.aiEdit.url} controls preload="metadata" playsInline className="aspect-[9/16] w-full rounded-2xl bg-midnight object-contain" />
                                    <ul className="flex flex-col gap-2 text-sm">
                                        {submission.aiEdit.history.map((h, i) => (
                                            <li key={`${h.at}-${i}`} className="rounded-2xl bg-paper/5 px-3 py-2">{h.summary}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                            <a href={submission.finalVideo.downloadUrl} download className={`${primary} inline-flex w-fit items-center`}>
                                ↓ {tr("Descarcă clipul final", "Download the final clip")}
                            </a>
                        </div>
                    )}
                    {status === "APPROVED" && (
                        <form
                            className="flex flex-col gap-2"
                            onSubmit={e => {
                                e.preventDefault();
                                void run(() => markPosted(submission.id, link.trim()));
                            }}
                        >
                            <p className="text-sm font-semibold">{tr("Ai postat? Pune linkul", "Posted it? Add the")} {PLATFORM_LABEL[platform]}{tr(":", " link:")}</p>
                            <div className="flex flex-wrap gap-2">
                                <input
                                    value={link}
                                    onChange={e => setLink(e.target.value)}
                                    type="url"
                                    required
                                    placeholder={platform === "TIKTOK" ? "https://www.tiktok.com/@contul-tau/video/…" : "https://…"}
                                    aria-label={tr("Linkul postării", "Link to the post")}
                                    className="h-10 min-w-0 flex-1 rounded-full border border-paper/20 bg-paper/5 px-4 text-sm outline-none focus:border-accent"
                                />
                                <button type="submit" disabled={busy || !link.trim()} className={primary}>
                                    {busy ? tr("Se salvează…", "Saving…") : tr("Am postat", "I posted it")}
                                </button>
                            </div>
                            {campaign.discountCode && <p className="text-xs text-paper/50">{tr(`Nu uita codul ${campaign.discountCode} și linkul tău scurt în descriere.`, `Don't forget the code ${campaign.discountCode} and your short link in the description.`)}</p>}
                        </form>
                    )}
                </>
            )}

            {submission && role === "BRAND" && status === "SENT" && active && (
                <AiEditPanel submission={submission} creatorName={creatorName} onChange={s => setSubmission(s)} />
            )}
            {submission && role === "BRAND" && status === "SENT" && active && (
                <div className="flex flex-col gap-2 border-t border-paper/10 pt-4">
                    <label htmlFor={`msg-${submission.id}`} className="text-sm font-semibold">
                        {tr(`Mesaj pentru ${creatorName ?? "creator"}`, `Message for ${creatorName ?? "the creator"}`)}
                    </label>
                    <textarea
                        id={`msg-${submission.id}`}
                        value={message}
                        onChange={e => setMessage(e.target.value)}
                        rows={3}
                        maxLength={4000}
                        placeholder={tr("Obligatoriu dacă ceri modificări; opțional la aprobare.", "Required if you request changes; optional when approving.")}
                        className="w-full rounded-2xl border border-paper/20 bg-paper/5 px-4 py-3 text-sm outline-none focus:border-accent"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <button type="button" disabled={busy} onClick={() => void writeWithAi()} className="text-sm font-medium text-paper/60 underline decoration-dotted underline-offset-4 hover:text-paper">
                            ✦ {tr("Scrie feedbackul cu AI", "Write the feedback with AI")}
                        </button>
                        <div className="flex flex-wrap gap-3">
                            <button type="button" disabled={busy || !message.trim()} onClick={() => void run(() => requestChanges(submission.id, message.trim()))} className={secondary}>
                                {tr("Cere modificări", "Request changes")}
                            </button>
                            <button
                                type="button"
                                disabled={busy || submission.aiEdit?.status === "PROCESSING"}
                                onClick={() => void run(() => approveClip(submission.id, message.trim()))}
                                className={primary}
                            >
                                {submission.aiEdit?.url ? tr("Aprobă versiunea editată", "Approve the edited version") : tr("Aprobă clipul", "Approve the clip")}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {submission && role === "BRAND" && status === "APPROVED" && (
                <>
                    <Note tone="ok">
                        {submission.finalVideo?.edited
                            ? tr(`Aprobat cu editările AI. ${creatorName ?? "Creatorul"} postează versiunea editată și pune linkul aici.`, `Approved with the AI edits. ${creatorName ?? "The creator"} posts the edited version and adds the link here.`)
                            : tr(`Aprobat. ${creatorName ?? "Creatorul"} îl postează și pune linkul aici.`, `Approved. ${creatorName ?? "The creator"} posts it and adds the link here.`)}{" "}
                        {submission.finalVideo && (
                            <a href={submission.finalVideo.downloadUrl} download className="font-semibold underline underline-offset-4">
                                {tr("descarcă clipul final", "download the final clip")}
                            </a>
                        )}
                    </Note>
                    <div className="flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold">{tr("Rapoarte", "Reports")}</p>
                            <button type="button" disabled className={primary} title={tr("Raportul măsoară postarea, deci are nevoie de linkul ei", "The report measures the post, so it needs its link")}>
                                {tr("Generează raport", "Generate report")}
                            </button>
                        </div>
                        <p className="text-xs text-paper/50">
                            {tr(`Butonul se activează după ce ${creatorName ?? "creatorul"} apasă „Am postat” în contul lui și pune linkul postării. Apoi alegi raportul la 24 de ore sau la 7 zile.`, `The button is enabled once ${creatorName ?? "the creator"} presses “I posted it” in their account and adds the post link. Then you choose the report at 24 hours or at 7 days.`)}
                        </p>
                    </div>
                </>
            )}
            {submission && role === "BRAND" && status === "CHANGES_REQUESTED" && <Note>{tr(`Ai cerut modificări. Aștepți versiunea ${submission.version + 1}.`, `You requested changes. You are waiting for version ${submission.version + 1}.`)}</Note>}

            {posted && (
                <div className="flex flex-col gap-4">
                    <Note tone="ok">
                        {tr("Postat pe", "Posted on")} {formatDayLong(posted.postedAt)} ·{" "}
                        <a href={posted.url} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4">
                            {tr("deschide postarea", "open the post")}
                        </a>
                    </Note>
                    <Reports role={role} reports={mine} campaignId={campaign.id} submissionId={submission!.id} onCreated={onChanged} />
                </div>
            )}

            {error && <p className="text-sm text-red-300">{error}</p>}
        </Card>
    );
}
