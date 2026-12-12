import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { errorMessage, fieldErrors } from "../../lib/api";
import type { Platform } from "../../lib/influencer";
import { createCampaign, getCampaignForm, getOptions } from "../../lib/sponsor";
import type { CampaignForm, CampaignInput, FormField, Option, RequirementType, SponsorCampaign } from "../../lib/sponsor";

// Formularul de ofertă de campanie. Etichetele, ajutorul și opțiunile vin din GET /sponsor/campaigns/form,
// iar numele câmpurilor sunt exact id-urile de acolo (aceleași chei pleacă la backend și vin înapoi în erori).

type Slot = { platform: Platform; count: string };
type Row = { creatorId: string; slots: Slot[]; deadline: string; fee: string; expectedViews: string };
type Req = { text: string; type: RequirementType };

const input =
    "h-11 w-full rounded-xl border border-paper/15 bg-paper/[0.04] px-3 text-sm text-paper outline-none transition-colors placeholder:text-paper/30 focus:border-accent";
const emptyRow = (): Row => ({ creatorId: "", slots: [{ platform: "TIKTOK", count: "1" }], deadline: "", fee: "", expectedViews: "" });

// lei → bani (backend-ul primește întregi în bani)
const toBani = (lei: string) => Math.round(Number(lei.replace(",", ".")) * 100);
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);

function findField(form: CampaignForm | null, id: string): FormField | undefined {
    for (const section of form?.sections ?? []) for (const field of section.fields) if (field.id === id) return field;
    return undefined;
}

function Field({ id, label, help, error, required, children }: { id: string; label: string; help?: string; error?: string; required?: boolean; children: ReactNode }) {
    return (
        <label htmlFor={id} className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">
                {label}
                {required && <span className="text-accent"> *</span>}
            </span>
            {children}
            {error ? <span className="text-xs text-red-300">{error}</span> : help ? <span className="text-xs text-paper/40">{help}</span> : null}
        </label>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <fieldset className="flex flex-col gap-4 rounded-2xl border border-paper/10 p-4 sm:p-5">
            <legend className="px-2 text-xs font-medium uppercase tracking-widest text-paper/50">{title}</legend>
            {children}
        </fieldset>
    );
}

export default function CampaignFormModal({ onClose, onCreated }: { onClose: () => void; onCreated: (c: SponsorCampaign) => void }) {
    const closeRef = useRef<HTMLButtonElement>(null);
    const [form, setForm] = useState<CampaignForm | null>(null);
    const [creators, setCreators] = useState<Option[]>([]);
    const [festivals, setFestivals] = useState<Option[]>([]);
    const [loadError, setLoadError] = useState("");

    const [v, setV] = useState({
        title: "", product: "", description: "", festivalId: "", startsAt: "", endsAt: "",
        discountCode: "", targetUrl: "", budget: "", cpm: "25",
    });
    const [requirements, setRequirements] = useState<Req[]>([{ text: "", type: "SPOKEN" }]);
    const [rows, setRows] = useState<Row[]>([emptyRow()]);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [formError, setFormError] = useState("");
    const [saving, setSaving] = useState<"draft" | "publish" | null>(null);

    useEffect(() => {
        closeRef.current?.focus();
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    useEffect(() => {
        Promise.all([getCampaignForm(), getOptions("CREATOR"), getOptions("FESTIVAL")])
            .then(([f, c, fe]) => {
                setForm(f);
                setCreators(c);
                setFestivals(fe);
            })
            .catch(e => setLoadError(errorMessage(e)));
    }, []);

    const label = (id: string, fallback: string) => findField(form, id)?.label ?? fallback;
    const help = (id: string) => findField(form, id)?.help;
    const deliverableField = (id: string) => findField(form, "deliverables")?.itemFields?.find(f => f.id === id);
    const platforms = deliverableField("slots")?.itemFields?.find(f => f.id === "platform")?.options ?? [];
    const requirementTypes = findField(form, "requirements")?.itemFields?.find(f => f.id === "type")?.options ?? [];

    const totalFees = useMemo(() => rows.reduce((t, r) => t + (Number(r.fee.replace(",", ".")) || 0), 0), [rows]);
    // eroarea unui câmp dispare de îndată ce îl modifici
    const clear = (...keys: string[]) => setErrors(prev => (keys.some(k => k in prev) ? Object.fromEntries(Object.entries(prev).filter(([k]) => !keys.includes(k))) : prev));
    const set = (key: keyof typeof v) => (e: { target: { value: string } }) => {
        clear(key);
        setV(prev => ({ ...prev, [key]: e.target.value }));
    };
    const setRow = (i: number, patch: Partial<Row>) => {
        clear(...Object.keys(patch).map(k => `deliverables.${i}.${k}`));
        setRows(prev => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    };

    // câmpurile goale primesc un mesaj clar înainte de trimitere (restul regulilor le verifică backend-ul)
    const missing = () => {
        const out: Record<string, string> = {};
        if (!v.title.trim()) out.title = "Completează titlul.";
        if (!v.product.trim()) out.product = "Completează produsul.";
        if (!v.budget.trim()) out.budget = "Completează bugetul.";
        rows.forEach((r, i) => {
            if (!r.creatorId) out[`deliverables.${i}.creatorId`] = "Alege influencerul.";
            if (!r.deadline) out[`deliverables.${i}.deadline`] = "Alege termenul.";
            if (!r.fee.trim()) out[`deliverables.${i}.fee`] = "Completează onorariul.";
            if (!r.expectedViews.trim()) out[`deliverables.${i}.expectedViews`] = "Completează vizualizările așteptate.";
        });
        return out;
    };

    const submit = async (publish: boolean) => {
        setFormError("");
        const empty = missing();
        setErrors(empty);
        if (Object.keys(empty).length) {
            setFormError("Completează câmpurile marcate.");
            return;
        }
        setSaving(publish ? "publish" : "draft");
        const body: CampaignInput = {
            title: v.title,
            product: v.product,
            description: v.description || null,
            festivalId: v.festivalId || null,
            startsAt: toIso(v.startsAt),
            endsAt: toIso(v.endsAt),
            discountCode: v.discountCode || null,
            targetUrl: v.targetUrl || null,
            budget: v.budget ? toBani(v.budget) : 0,
            cpm: toBani(v.cpm || "0"),
            requirements: requirements.filter(r => r.text.trim()).map(r => ({ text: r.text, type: r.type })),
            deliverables: rows.map(r => ({
                creatorId: r.creatorId,
                slots: r.slots.map(s => ({ platform: s.platform, count: Number(s.count) || 0 })),
                deadline: toIso(r.deadline) ?? "",
                fee: r.fee ? toBani(r.fee) : 0,
                expectedViews: Number(r.expectedViews) || 0,
            })),
            publish,
        };
        try {
            onCreated(await createCampaign(body));
        } catch (e) {
            const fe = fieldErrors(e);
            setErrors(fe);
            setFormError(Object.keys(fe).length ? "Verifică câmpurile marcate." : errorMessage(e));
        } finally {
            setSaving(null);
        }
    };

    return (
        <div className="fixed inset-0 z-50 grid place-items-center bg-midnight/80 p-3 backdrop-blur-sm sm:p-6" onMouseDown={e => e.target === e.currentTarget && onClose()}>
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="offer-title"
                className="flex max-h-[calc(100svh-1.5rem)] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-paper/15 bg-page text-paper shadow-2xl"
            >
                <div className="flex items-start justify-between gap-4 border-b border-paper/10 p-5 sm:p-6">
                    <div>
                        <h2 id="offer-title" className="text-xl font-bold">
                            Ofertă nouă de campanie
                        </h2>
                        <p className="mt-1 text-sm text-paper/60">Influencerii aleși primesc invitația pe email și o acceptă sau o refuză.</p>
                    </div>
                    <button ref={closeRef} type="button" onClick={onClose} aria-label="Închide" className="grid size-9 shrink-0 place-items-center rounded-full text-lg transition-colors hover:bg-paper/10">
                        ✕
                    </button>
                </div>

                <div data-lenis-prevent className="flex flex-1 flex-col gap-5 overflow-y-auto p-5 sm:p-6">
                    {loadError && <p className="rounded-2xl bg-red-500/10 p-4 text-sm text-red-300">{loadError}</p>}

                    <Section title="Despre campanie">
                        <Field id="title" label={label("title", "Titlul campaniei")} required error={errors.title}>
                            <input id="title" name="title" className={input} value={v.title} onChange={set("title")} maxLength={140} placeholder="Weekend la Cartofiseria" />
                        </Field>
                        <Field id="product" label={label("product", "Produsul promovat")} required error={errors.product}>
                            <input id="product" name="product" className={input} value={v.product} onChange={set("product")} maxLength={200} placeholder="Cartofi cu parmezan" />
                        </Field>
                        <Field id="description" label={label("description", "Descriere pentru influencer")} help={help("description")} error={errors.description}>
                            <textarea id="description" name="description" rows={3} className={`${input} h-auto py-2.5`} value={v.description} onChange={set("description")} maxLength={4000} />
                        </Field>
                        <Field id="festivalId" label={label("festivalId", "Festival")} error={errors.festivalId}>
                            <select id="festivalId" name="festivalId" className={input} value={v.festivalId} onChange={set("festivalId")}>
                                <option value="">Fără festival</option>
                                {festivals.map(f => (
                                    <option key={f.id} value={f.id}>
                                        {f.name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    </Section>

                    <Section title="Perioada și promovarea">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field id="startsAt" label={label("startsAt", "Începe")} help={help("startsAt")} error={errors.startsAt}>
                                <input id="startsAt" name="startsAt" type="datetime-local" className={input} value={v.startsAt} onChange={set("startsAt")} />
                            </Field>
                            <Field id="endsAt" label={label("endsAt", "Se termină")} help={help("endsAt")} error={errors.endsAt}>
                                <input id="endsAt" name="endsAt" type="datetime-local" className={input} value={v.endsAt} onChange={set("endsAt")} />
                            </Field>
                            <Field id="discountCode" label={label("discountCode", "Cod de reducere")} help={help("discountCode")} error={errors.discountCode}>
                                <input id="discountCode" name="discountCode" className={`${input} uppercase`} value={v.discountCode} onChange={set("discountCode")} maxLength={40} placeholder="BEACH20" />
                            </Field>
                            <Field id="targetUrl" label={label("targetUrl", "Link spre ofertă")} help={help("targetUrl")} error={errors.targetUrl}>
                                <input id="targetUrl" name="targetUrl" type="url" className={input} value={v.targetUrl} onChange={set("targetUrl")} placeholder="https://" />
                            </Field>
                        </div>
                    </Section>

                    <Section title="Buget">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field id="budget" label={`${label("budget", "Buget total")} (lei)`} required error={errors.budget} help={`Onorariile alese acum: ${totalFees.toLocaleString("ro-RO")} lei`}>
                                <input id="budget" name="budget" inputMode="decimal" className={input} value={v.budget} onChange={set("budget")} placeholder="2000" />
                            </Field>
                            <Field id="cpm" label={`${label("cpm", "CPM")} (lei)`} required help={help("cpm")} error={errors.cpm}>
                                <input id="cpm" name="cpm" inputMode="decimal" className={input} value={v.cpm} onChange={set("cpm")} />
                            </Field>
                        </div>
                    </Section>

                    <Section title={label("requirements", "Ce trebuie să apară în clip")}>
                        {requirements.map((r, i) => (
                            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_12rem_auto]">
                                <input
                                    name={`requirements.${i}.text`}
                                    aria-label={`Cerința ${i + 1}`}
                                    className={input}
                                    value={r.text}
                                    onChange={e => setRequirements(prev => prev.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                                    placeholder="Spune numele brandului"
                                />
                                <select
                                    name={`requirements.${i}.type`}
                                    aria-label="Tipul cerinței"
                                    className={input}
                                    value={r.type}
                                    onChange={e => setRequirements(prev => prev.map((x, j) => (j === i ? { ...x, type: e.target.value as RequirementType } : x)))}
                                >
                                    {requirementTypes.map(o => (
                                        <option key={o.value} value={o.value}>
                                            {o.label}
                                        </option>
                                    ))}
                                </select>
                                <button type="button" aria-label="Șterge cerința" onClick={() => setRequirements(prev => prev.filter((_, j) => j !== i))} className="h-11 rounded-xl px-3 text-paper/50 hover:bg-paper/10 hover:text-paper">
                                    ✕
                                </button>
                                {errors[`requirements.${i}.text`] && <span className="text-xs text-red-300 sm:col-span-3">{errors[`requirements.${i}.text`]}</span>}
                            </div>
                        ))}
                        <button type="button" onClick={() => setRequirements(prev => [...prev, { text: "", type: "OTHER" }])} className="self-start rounded-full border border-paper/20 px-4 py-2 text-sm font-medium hover:border-accent">
                            + Adaugă cerință
                        </button>
                    </Section>

                    <Section title={label("deliverables", "Influenceri invitați")}>
                        {errors.deliverables && <p className="text-xs text-red-300">{errors.deliverables}</p>}
                        {rows.map((r, i) => {
                            const err = (k: string) => errors[`deliverables.${i}.${k}`];
                            return (
                                <div key={i} className="flex flex-col gap-3 rounded-2xl bg-paper/[0.03] p-4">
                                    <div className="flex items-center justify-between">
                                        <p className="text-sm font-semibold">Influencer {i + 1}</p>
                                        {rows.length > 1 && (
                                            <button type="button" onClick={() => setRows(prev => prev.filter((_, j) => j !== i))} className="text-xs text-paper/50 hover:text-paper">
                                                Scoate
                                            </button>
                                        )}
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <Field id={`deliverables.${i}.creatorId`} label={deliverableField("creatorId")?.label ?? "Influencer"} required error={err("creatorId")}>
                                            <select id={`deliverables.${i}.creatorId`} name={`deliverables.${i}.creatorId`} className={input} value={r.creatorId} onChange={e => setRow(i, { creatorId: e.target.value })}>
                                                <option value="">Alege influencerul</option>
                                                {creators.map(c => (
                                                    <option key={c.id} value={c.id}>
                                                        {c.name}
                                                        {c.niche ? ` · ${c.niche}` : ""}
                                                    </option>
                                                ))}
                                            </select>
                                        </Field>
                                        <Field id={`deliverables.${i}.deadline`} label={deliverableField("deadline")?.label ?? "Termen"} required error={err("deadline")}>
                                            <input id={`deliverables.${i}.deadline`} name={`deliverables.${i}.deadline`} type="datetime-local" className={input} value={r.deadline} onChange={e => setRow(i, { deadline: e.target.value })} />
                                        </Field>
                                        <Field id={`deliverables.${i}.fee`} label={`${deliverableField("fee")?.label ?? "Onorariu"} (lei)`} required error={err("fee")}>
                                            <input id={`deliverables.${i}.fee`} name={`deliverables.${i}.fee`} inputMode="decimal" className={input} value={r.fee} onChange={e => setRow(i, { fee: e.target.value })} placeholder="1000" />
                                        </Field>
                                        <Field id={`deliverables.${i}.expectedViews`} label={deliverableField("expectedViews")?.label ?? "Vizualizări așteptate"} required error={err("expectedViews")}>
                                            <input id={`deliverables.${i}.expectedViews`} name={`deliverables.${i}.expectedViews`} inputMode="numeric" className={input} value={r.expectedViews} onChange={e => setRow(i, { expectedViews: e.target.value })} placeholder="50000" />
                                        </Field>
                                    </div>
                                    <div className="flex flex-col gap-2">
                                        <span className="text-sm font-medium">{deliverableField("slots")?.label ?? "Clipuri cerute"}</span>
                                        {r.slots.map((s, k) => (
                                            <div key={k} className="grid grid-cols-[1fr_6rem_auto] gap-2">
                                                <select
                                                    name={`deliverables.${i}.slots.${k}.platform`}
                                                    aria-label="Platformă"
                                                    className={input}
                                                    value={s.platform}
                                                    onChange={e => setRow(i, { slots: r.slots.map((x, m) => (m === k ? { ...x, platform: e.target.value as Platform } : x)) })}
                                                >
                                                    {platforms.map(o => (
                                                        <option key={o.value} value={o.value}>
                                                            {o.label}
                                                        </option>
                                                    ))}
                                                </select>
                                                <input
                                                    name={`deliverables.${i}.slots.${k}.count`}
                                                    aria-label="Număr de clipuri"
                                                    inputMode="numeric"
                                                    className={input}
                                                    value={s.count}
                                                    onChange={e => setRow(i, { slots: r.slots.map((x, m) => (m === k ? { ...x, count: e.target.value } : x)) })}
                                                />
                                                <button
                                                    type="button"
                                                    aria-label="Șterge platforma"
                                                    disabled={r.slots.length === 1}
                                                    onClick={() => setRow(i, { slots: r.slots.filter((_, m) => m !== k) })}
                                                    className="h-11 rounded-xl px-3 text-paper/50 hover:bg-paper/10 hover:text-paper disabled:opacity-30"
                                                >
                                                    ✕
                                                </button>
                                            </div>
                                        ))}
                                        {err("slots") && <span className="text-xs text-red-300">{err("slots")}</span>}
                                        {r.slots.length < platforms.length && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const free = platforms.find(o => !r.slots.some(x => x.platform === o.value));
                                                    if (free) setRow(i, { slots: [...r.slots, { platform: free.value as Platform, count: "1" }] });
                                                }}
                                                className="self-start text-xs font-medium text-paper/60 hover:text-paper"
                                            >
                                                + Altă platformă
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                        <button type="button" onClick={() => setRows(prev => [...prev, emptyRow()])} className="self-start rounded-full border border-paper/20 px-4 py-2 text-sm font-medium hover:border-accent">
                            + Adaugă influencer
                        </button>
                    </Section>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-paper/10 p-5 sm:p-6">
                    <p role="alert" className="text-sm text-red-300">
                        {formError}
                    </p>
                    <div className="flex flex-wrap gap-3">
                        <button
                            type="button"
                            disabled={!!saving || !form}
                            onClick={() => void submit(false)}
                            className="h-11 rounded-full border border-paper/20 px-5 text-sm font-medium transition-colors hover:border-accent disabled:opacity-50"
                        >
                            {saving === "draft" ? "Se salvează…" : "Salvează ca ciornă"}
                        </button>
                        <button
                            type="button"
                            disabled={!!saving || !form}
                            onClick={() => void submit(true)}
                            className="h-11 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90 disabled:opacity-50"
                        >
                            {saving === "publish" ? "Se trimite…" : "Publică și trimite invitațiile"}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
