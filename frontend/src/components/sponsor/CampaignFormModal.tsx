import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { errorMessage, fieldErrors } from "../../lib/api";
import { useAuth } from "../../lib/AuthContext";
import { formatDayLong } from "../../lib/format";
import type { Platform } from "../../lib/influencer";
import { createCampaign, getCampaignForm, getOptions } from "../../lib/sponsor";
import type { CampaignForm, CampaignInput, FormField, Option, RequirementType, SponsorCampaign } from "../../lib/sponsor";

// Oferta de campanie, scrisă ca un contract: articole numerotate, cu spațiile de completat direct în text.
// Opțiunile și textele de ajutor vin din GET /sponsor/campaigns/form, iar fiecare câmp are ca `name` id-ul de acolo
// (aceleași chei pleacă la backend și vin înapoi în erori, ex. `deliverables.0.fee`).

type Slot = { platform: Platform; count: string };
type Row = { creatorId: string; slots: Slot[]; deadline: string; fee: string; expectedViews: string };
type Req = { text: string; type: RequirementType };

const emptyRow = (): Row => ({ creatorId: "", slots: [{ platform: "TIKTOK", count: "1" }], deadline: "", fee: "", expectedViews: "" });

// lei → bani (backend-ul primește întregi în bani)
const toBani = (lei: string) => Math.round(Number(lei.replace(",", ".")) * 100);
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);
const lei = (n: number) => n.toLocaleString("ro-RO", { maximumFractionDigits: 2 });

function findField(form: CampaignForm | null, id: string): FormField | undefined {
    for (const section of form?.sections ?? []) for (const field of section.fields) if (field.id === id) return field;
    return undefined;
}

// ---------- Spațiile de completat din text ----------

const blank =
    "mx-1 inline-block border-0 border-b border-dotted border-midnight/50 bg-transparent px-1 pb-0.5 font-contract text-[0.95em] font-bold text-midnight outline-none transition-colors placeholder:font-normal placeholder:italic placeholder:text-midnight/35 focus:border-solid focus:border-midnight";
const invalid = "border-solid border-red-600 bg-red-50";

function Blank({ name, label, value, onChange, error, placeholder, width = "12ch", type = "text", inputMode }: {
    name: string; label: string; value: string; onChange: (v: string) => void; error?: string; placeholder?: string; width?: string;
    type?: string; inputMode?: "decimal" | "numeric";
}) {
    return (
        <input
            id={name}
            name={name}
            type={type}
            inputMode={inputMode}
            aria-label={label}
            aria-invalid={!!error}
            title={error}
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={placeholder}
            style={{ width }}
            className={`${blank} ${error ? invalid : ""}`}
        />
    );
}

function BlankSelect({ name, value, onChange, error, children, label }: {
    name: string; value: string; onChange: (v: string) => void; error?: string; children: ReactNode; label: string;
}) {
    return (
        <select
            id={name}
            name={name}
            aria-label={label}
            aria-invalid={!!error}
            title={error}
            value={value}
            onChange={e => onChange(e.target.value)}
            className={`${blank} cursor-pointer pr-1 ${error ? invalid : ""}`}
        >
            {children}
        </select>
    );
}

// Erorile unui articol, scrise sub el, ca o notă pe marginea contractului
function Notes({ messages }: { messages: (string | undefined)[] }) {
    const list = messages.filter(Boolean);
    if (!list.length) return null;
    return (
        <ul className="mt-2 flex flex-col gap-0.5 font-sans text-xs text-red-700">
            {list.map((m, i) => (
                <li key={i}>⚠ {m}</li>
            ))}
        </ul>
    );
}

function Article({ n, title, children }: { n: number | string; title: string; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-3">
            <h3 className="font-contract text-sm font-bold uppercase tracking-[0.18em]">
                {typeof n === "number" ? `Art. ${n}.` : n} {title}
            </h3>
            <div className="flex flex-col gap-3 text-[0.95rem] leading-[2.1]">{children}</div>
        </section>
    );
}

const addLink = "font-sans text-xs font-semibold text-midnight/60 underline decoration-dotted underline-offset-4 hover:text-midnight";

export default function CampaignFormModal({ onClose, onCreated }: { onClose: () => void; onCreated: (c: SponsorCampaign) => void }) {
    const { user } = useAuth();
    const brandName = user?.organization.name ?? "Brandul";
    const closeRef = useRef<HTMLButtonElement>(null);
    const [today] = useState(() => new Date());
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

    const deliverableField = (id: string) => findField(form, "deliverables")?.itemFields?.find(f => f.id === id);
    const platforms = deliverableField("slots")?.itemFields?.find(f => f.id === "platform")?.options ?? [];
    const requirementTypes = findField(form, "requirements")?.itemFields?.find(f => f.id === "type")?.options ?? [];

    const totalFees = useMemo(() => rows.reduce((t, r) => t + (Number(r.fee.replace(",", ".")) || 0), 0), [rows]);
    // eroarea unui câmp dispare de îndată ce îl modifici
    const clear = (...keys: string[]) => setErrors(prev => (keys.some(k => k in prev) ? Object.fromEntries(Object.entries(prev).filter(([k]) => !keys.includes(k))) : prev));
    const set = (key: keyof typeof v) => (value: string) => {
        clear(key);
        setV(prev => ({ ...prev, [key]: value }));
    };
    const setRow = (i: number, patch: Partial<Row>) => {
        clear(...Object.keys(patch).map(k => `deliverables.${i}.${k}`));
        setRows(prev => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    };
    const setReq = (i: number, patch: Partial<Req>) => {
        clear(`requirements.${i}.text`, `requirements.${i}.type`);
        setRequirements(prev => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    };

    // câmpurile goale primesc un mesaj clar înainte de trimitere (restul regulilor le verifică backend-ul)
    const missing = () => {
        const out: Record<string, string> = {};
        if (!v.title.trim()) out.title = "Completează numele campaniei.";
        if (!v.product.trim()) out.product = "Completează produsul promovat.";
        if (!v.budget.trim()) out.budget = "Completează bugetul total.";
        rows.forEach((r, i) => {
            if (!r.creatorId) out[`deliverables.${i}.creatorId`] = `Creatorul nr. ${i + 1}: alege creatorul.`;
            if (!r.deadline) out[`deliverables.${i}.deadline`] = `Creatorul nr. ${i + 1}: alege termenul.`;
            if (!r.fee.trim()) out[`deliverables.${i}.fee`] = `Creatorul nr. ${i + 1}: completează onorariul.`;
            if (!r.expectedViews.trim()) out[`deliverables.${i}.expectedViews`] = `Creatorul nr. ${i + 1}: completează ținta de vizualizări.`;
        });
        return out;
    };

    const submit = async (publish: boolean) => {
        setFormError("");
        const empty = missing();
        setErrors(empty);
        if (Object.keys(empty).length) {
            setFormError("Contractul are spații necompletate (marcate cu roșu).");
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
            setFormError(Object.keys(fe).length ? "Verifică spațiile marcate cu roșu." : errorMessage(e));
        } finally {
            setSaving(null);
        }
    };

    const e = (key: string) => errors[key];
    const rowErrors = (i: number) => Object.entries(errors).filter(([k]) => k.startsWith(`deliverables.${i}.`)).map(([, m]) => m);
    const reqErrors = Object.entries(errors).filter(([k]) => k.startsWith("requirements")).map(([, m]) => m);

    return (
        <div className="fixed inset-0 z-50 flex flex-col bg-midnight/85 backdrop-blur-sm" onMouseDown={ev => ev.target === ev.currentTarget && onClose()}>
            {/* bara de sus: titlul ferestrei și închiderea */}
            <div className="flex items-center justify-between gap-4 px-4 py-3 text-paper sm:px-6">
                <p className="text-sm text-paper/70">
                    Ofertă nouă · <span className="text-paper">devine contract când creatorul o acceptă</span>
                </p>
                <button ref={closeRef} type="button" onClick={onClose} aria-label="Închide" className="grid size-9 place-items-center rounded-full text-lg transition-colors hover:bg-paper/10">
                    ✕
                </button>
            </div>

            <div data-lenis-prevent className="flex-1 overflow-y-auto px-3 pb-6 sm:px-6" onMouseDown={ev => ev.target === ev.currentTarget && onClose()}>
                {/* foaia de contract */}
                <article
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="contract-title"
                    className="mx-auto flex w-full max-w-3xl flex-col gap-8 rounded-sm bg-[#fbfaf5] px-6 py-10 font-contract text-midnight shadow-[0_30px_80px_rgba(0,0,0,0.55)] sm:px-14 sm:py-14"
                >
                    <header className="flex flex-col items-center gap-3 border-b-2 border-double border-midnight/40 pb-8 text-center">
                        <p className="font-sans text-xs font-semibold uppercase tracking-[0.35em] text-midnight/60">
                            BrandScope<span className="text-[#3fbf12]">.</span>
                        </p>
                        <h2 id="contract-title" className="text-2xl font-bold uppercase tracking-[0.12em] sm:text-3xl">
                            Contract de colaborare
                        </h2>
                        <p className="text-sm italic text-midnight/70">pentru campania de promovare prin creatori de conținut</p>
                        <p className="font-sans text-xs text-midnight/50">
                            Nr. se atribuie la trimitere · încheiat azi, {formatDayLong(today)}
                        </p>
                    </header>

                    {loadError && <p className="font-sans text-sm text-red-700">{loadError}</p>}

                    <Article n={1} title="Părțile">
                        <p>
                            <span className="text-midnight/50">1.1.</span> <strong>{brandName}</strong>, denumit în continuare <em>„Brandul”</em>, și creatorii de conținut
                            enumerați în <strong>Anexa 1</strong>, denumiți fiecare <em>„Creatorul”</em>, au convenit asupra prezentului contract.
                        </p>
                    </Article>

                    <Article n={2} title="Obiectul contractului">
                        <p>
                            <span className="text-midnight/50">2.1.</span> Creatorul realizează și publică conținut pentru campania
                            <Blank name="title" label="Numele campaniei" value={v.title} onChange={set("title")} error={e("title")} placeholder="numele campaniei" width="22ch" />, care promovează produsul
                            <Blank name="product" label="Produsul promovat" value={v.product} onChange={set("product")} error={e("product")} placeholder="produsul" width="20ch" />
                            {festivals.length > 0 && (
                                <>
                                    {" "}în cadrul
                                    <BlankSelect name="festivalId" value={v.festivalId} onChange={set("festivalId")} error={e("festivalId")} label="Festival">
                                        <option value="">niciunui festival</option>
                                        {festivals.map(f => (
                                            <option key={f.id} value={f.id}>
                                                festivalului {f.name}
                                            </option>
                                        ))}
                                    </BlankSelect>
                                </>
                            )}
                            .
                        </p>
                        <div>
                            <p>
                                <span className="text-midnight/50">2.2.</span> Indicații ale Brandului pentru Creator <span className="italic text-midnight/50">(opțional)</span>:
                            </p>
                            <textarea
                                name="description"
                                aria-label="Indicații pentru creator"
                                rows={3}
                                value={v.description}
                                onChange={ev => set("description")(ev.target.value)}
                                maxLength={4000}
                                placeholder="tonul, ideile, ce să evite…"
                                className="mt-1 w-full resize-y border-0 border-l-2 border-midnight/20 bg-midnight/[0.03] px-4 py-2 font-contract text-[0.95rem] italic leading-7 text-midnight outline-none placeholder:text-midnight/35 focus:border-midnight"
                            />
                        </div>
                        <Notes messages={[e("title"), e("product"), e("festivalId"), e("description")]} />
                    </Article>

                    <Article n={3} title="Durata">
                        <p>
                            <span className="text-midnight/50">3.1.</span> Campania se desfășoară de la
                            <Blank name="startsAt" label="Începutul campaniei" type="datetime-local" value={v.startsAt} onChange={set("startsAt")} error={e("startsAt")} width="23ch" /> până la
                            <Blank name="endsAt" label="Finalul campaniei" type="datetime-local" value={v.endsAt} onChange={set("endsAt")} error={e("endsAt")} width="23ch" />.
                        </p>
                        <p className="font-sans text-xs leading-5 text-midnight/50">
                            Necompletat: campania începe la trimitere și se încheie la ultimul termen din Anexa 1. După trimitere, finalul se poate doar prelungi.
                        </p>
                        <Notes messages={[e("startsAt"), e("endsAt")]} />
                    </Article>

                    <Article n={4} title="Conținutul clipurilor">
                        <p>
                            <span className="text-midnight/50">4.1.</span> Fiecare clip publicat de Creator va respecta următoarele cerințe, verificate automat de BrandScope,
                            cu secunda și imaginea în care apar:
                        </p>
                        <ol className="flex flex-col gap-1 pl-2">
                            {requirements.map((r, i) => (
                                <li key={i} className="flex flex-wrap items-baseline gap-x-1">
                                    <span className="text-midnight/50">{String.fromCharCode(97 + i)})</span>
                                    <Blank
                                        name={`requirements.${i}.text`} label={`Cerința ${i + 1}`}
                                        value={r.text}
                                        onChange={text => setReq(i, { text })}
                                        error={e(`requirements.${i}.text`)}
                                        placeholder="ex. spune numele brandului"
                                        width="min(30ch, 100%)"
                                    />
                                    <span className="text-midnight/50">—</span>
                                    <BlankSelect name={`requirements.${i}.type`} value={r.type} onChange={type => setReq(i, { type: type as RequirementType })} label="Tipul cerinței">
                                        {requirementTypes.map(o => (
                                            <option key={o.value} value={o.value}>
                                                {o.label.toLowerCase()}
                                            </option>
                                        ))}
                                    </BlankSelect>
                                    <button type="button" onClick={() => setRequirements(prev => prev.filter((_, j) => j !== i))} className="ml-1 font-sans text-xs text-midnight/40 hover:text-red-700" aria-label={`Șterge cerința ${i + 1}`}>
                                        șterge
                                    </button>
                                </li>
                            ))}
                        </ol>
                        <button type="button" onClick={() => setRequirements(prev => [...prev, { text: "", type: "OTHER" }])} className={`${addLink} self-start`}>
                            + adaugă o cerință
                        </button>
                        <Notes messages={reqErrors} />
                    </Article>

                    <Article n={5} title="Promovarea">
                        <p>
                            <span className="text-midnight/50">5.1.</span> Creatorul menționează codul de reducere
                            <Blank name="discountCode" label="Codul de reducere" value={v.discountCode} onChange={value => set("discountCode")(value.toUpperCase())} error={e("discountCode")} placeholder="ex. BEACH20" width="12ch" />
                            și trimite publicul către
                            <Blank name="targetUrl" label="Linkul spre ofertă" type="url" value={v.targetUrl} onChange={set("targetUrl")} error={e("targetUrl")} placeholder="https://…" width="24ch" />
                            , prin linkul scurt personal pe care îl primește la acceptare.
                        </p>
                        <Notes messages={[e("discountCode"), e("targetUrl")]} />
                    </Article>

                    <Article n={6} title="Valoarea contractului">
                        <p>
                            <span className="text-midnight/50">6.1.</span> Bugetul total al campaniei este de
                            <Blank name="budget" label="Bugetul total, în lei" inputMode="decimal" value={v.budget} onChange={set("budget")} error={e("budget")} placeholder="0" width="10ch" />
                            lei, din care onorariile creatorilor din Anexa 1 însumează <strong>{lei(totalFees)} lei</strong>.
                        </p>
                        <p>
                            <span className="text-midnight/50">6.2.</span> Pentru comparația din rapoarte, costul reclamelor plătite se consideră
                            <Blank name="cpm" label="Costul la 1.000 de afișări, în lei" inputMode="decimal" value={v.cpm} onChange={set("cpm")} error={e("cpm")} width="6ch" />
                            lei la 1.000 de afișări.
                        </p>
                        <Notes messages={[e("budget"), e("cpm")]} />
                    </Article>

                    <Article n={7} title="Acceptarea și rapoartele">
                        <p>
                            <span className="text-midnight/50">7.1.</span> Oferta devine contract în momentul în care Creatorul o acceptă din contul său BrandScope. Creatorul are la
                            dispoziție 72 de ore pentru răspuns, dar nu mai mult decât termenul din Anexa 1.
                        </p>
                        <p>
                            <span className="text-midnight/50">7.2.</span> După acceptare, termenii nu se mai modifică. Rezultatele fiecărei postări se raportează automat la 24 de ore
                            și la 7 zile de la publicare.
                        </p>
                    </Article>

                    {/* Anexa 1: creatorii și ce livrează fiecare */}
                    <section className="flex flex-col gap-4 border-t border-midnight/20 pt-8">
                        <h3 className="text-center font-contract text-sm font-bold uppercase tracking-[0.18em]">Anexa 1 · Creatori și livrabile</h3>
                        {errors.deliverables && <Notes messages={[errors.deliverables]} />}
                        {rows.map((r, i) => (
                            <div key={i} className="relative border border-midnight/15 bg-white/60 px-5 py-4 text-[0.95rem] leading-[2.2]">
                                <div className="flex items-center justify-between gap-3">
                                    <p className="font-sans text-xs font-semibold uppercase tracking-widest text-midnight/50">Creatorul nr. {i + 1}</p>
                                    {rows.length > 1 && (
                                        <button type="button" onClick={() => setRows(prev => prev.filter((_, j) => j !== i))} className="font-sans text-xs text-midnight/40 hover:text-red-700">
                                            scoate
                                        </button>
                                    )}
                                </div>
                                <p>
                                    <BlankSelect name={`deliverables.${i}.creatorId`} value={r.creatorId} onChange={creatorId => setRow(i, { creatorId })} error={e(`deliverables.${i}.creatorId`)} label="Creatorul">
                                        <option value="">alege creatorul</option>
                                        {creators.map(c => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}
                                                {c.niche ? ` (${c.niche})` : ""}
                                            </option>
                                        ))}
                                    </BlankSelect>
                                    se obligă să publice
                                    {r.slots.map((s, k) => (
                                        <span key={k} className="whitespace-nowrap">
                                            {k > 0 && (k === r.slots.length - 1 ? " și" : ",")}
                                            <Blank
                                                name={`deliverables.${i}.slots.${k}.count`} label="Numărul de clipuri"
                                                inputMode="numeric"
                                                value={s.count}
                                                onChange={count => setRow(i, { slots: r.slots.map((x, m) => (m === k ? { ...x, count } : x)) })}
                                                width="4ch"
                                            />
                                            {Number(s.count) === 1 ? "clip" : "clipuri"} pe
                                            <BlankSelect
                                                name={`deliverables.${i}.slots.${k}.platform`}
                                                value={s.platform}
                                                onChange={platform => setRow(i, { slots: r.slots.map((x, m) => (m === k ? { ...x, platform: platform as Platform } : x)) })}
                                                label="Platformă"
                                            >
                                                {platforms.map(o => (
                                                    <option key={o.value} value={o.value}>
                                                        {o.label}
                                                    </option>
                                                ))}
                                            </BlankSelect>
                                            {r.slots.length > 1 && (
                                                <button type="button" onClick={() => setRow(i, { slots: r.slots.filter((_, m) => m !== k) })} className="font-sans text-xs text-midnight/40 hover:text-red-700" aria-label="Șterge platforma">
                                                    ✕
                                                </button>
                                            )}
                                        </span>
                                    ))}
                                    , până la
                                    <Blank name={`deliverables.${i}.deadline`} label={`Termenul creatorului ${i + 1}`} type="datetime-local" value={r.deadline} onChange={deadline => setRow(i, { deadline })} error={e(`deliverables.${i}.deadline`)} width="23ch" />, pentru un onorariu de
                                    <Blank name={`deliverables.${i}.fee`} label={`Onorariul creatorului ${i + 1}, în lei`} inputMode="decimal" value={r.fee} onChange={fee => setRow(i, { fee })} error={e(`deliverables.${i}.fee`)} placeholder="0" width="9ch" />
                                    lei, cu o țintă de
                                    <Blank name={`deliverables.${i}.expectedViews`} label={`Ținta de vizualizări a creatorului ${i + 1}`} inputMode="numeric" value={r.expectedViews} onChange={expectedViews => setRow(i, { expectedViews })} error={e(`deliverables.${i}.expectedViews`)} placeholder="0" width="10ch" />
                                    vizualizări.
                                </p>
                                {r.slots.length < platforms.length && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const free = platforms.find(o => !r.slots.some(x => x.platform === o.value));
                                            if (free) setRow(i, { slots: [...r.slots, { platform: free.value as Platform, count: "1" }] });
                                        }}
                                        className={addLink}
                                    >
                                        + încă o platformă
                                    </button>
                                )}
                                <Notes messages={rowErrors(i)} />
                            </div>
                        ))}
                        <button type="button" onClick={() => setRows(prev => [...prev, emptyRow()])} className={`${addLink} self-center`}>
                            + adaugă un creator
                        </button>
                    </section>

                    {/* semnăturile */}
                    <section className="grid gap-8 pt-4 sm:grid-cols-2">
                        <div className="flex flex-col gap-2">
                            <p className="font-sans text-xs font-semibold uppercase tracking-widest text-midnight/50">Brandul</p>
                            <p className="border-b border-midnight/40 pb-1 text-2xl italic">{brandName}</p>
                            <p className="font-sans text-xs text-midnight/50">semnat electronic la trimiterea ofertei</p>
                        </div>
                        <div className="flex flex-col gap-2">
                            <p className="font-sans text-xs font-semibold uppercase tracking-widest text-midnight/50">Creatorul</p>
                            <p className="border-b border-midnight/40 pb-1 text-2xl italic text-midnight/25">în așteptare</p>
                            <p className="font-sans text-xs text-midnight/50">semnează prin acceptare, din contul BrandScope</p>
                        </div>
                    </section>
                </article>
            </div>

            {/* acțiunile, mereu vizibile jos */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-paper/10 bg-page px-4 py-4 text-paper sm:px-6">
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
                        {saving === "draft" ? "Se salvează…" : "Salvează ciorna"}
                    </button>
                    <button
                        type="button"
                        disabled={!!saving || !form}
                        onClick={() => void submit(true)}
                        className="h-11 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                        {saving === "publish" ? "Se trimite…" : "Semnează și trimite oferta"}
                    </button>
                </div>
            </div>
        </div>
    );
}
