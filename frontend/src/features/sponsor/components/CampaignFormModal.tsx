import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { errorMessage, fieldErrors } from "@/shared/lib/api";
import { tr, currentLang } from "@/shared/i18n/tr";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { useAuth } from "@/features/auth/AuthContext";
import { AnnexTitle, Article, ContractSheet, REQUIREMENT_LABEL, Signatures } from "@/features/campaigns/contract/ContractParts";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import type { Platform } from "@/features/influencer/influencer";
import { createCampaign, getCampaignForm, getOptions } from "@/features/sponsor/sponsor";
import type { CampaignForm, CampaignInput, FormField, Option, RequirementType, SponsorCampaign } from "@/features/sponsor/sponsor";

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
const lei = (n: number) => n.toLocaleString(currentLang() === "en" ? "en-GB" : "ro-RO", { maximumFractionDigits: 2 });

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

const addLink = "font-sans text-xs font-semibold text-midnight/60 underline decoration-dotted underline-offset-4 hover:text-midnight";

export default function CampaignFormModal({ onClose, onCreated }: { onClose: () => void; onCreated: (c: SponsorCampaign) => void }) {
    useI18n();
    const { user } = useAuth();
    const brandName = user?.organization.name ?? tr("Brandul", "The Brand");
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
        if (!v.title.trim()) out.title = tr("Completează numele campaniei.", "Fill in the campaign name.");
        if (!v.product.trim()) out.product = tr("Completează produsul promovat.", "Fill in the promoted product.");
        if (!v.budget.trim()) out.budget = tr("Completează bugetul total.", "Fill in the total budget.");
        rows.forEach((r, i) => {
            if (!r.creatorId) out[`deliverables.${i}.creatorId`] = tr(`Creatorul nr. ${i + 1}: alege creatorul.`, `Creator no. ${i + 1}: choose the creator.`);
            if (!r.deadline) out[`deliverables.${i}.deadline`] = tr(`Creatorul nr. ${i + 1}: alege termenul.`, `Creator no. ${i + 1}: choose the deadline.`);
            if (!r.fee.trim()) out[`deliverables.${i}.fee`] = tr(`Creatorul nr. ${i + 1}: completează onorariul.`, `Creator no. ${i + 1}: fill in the fee.`);
            if (!r.expectedViews.trim()) out[`deliverables.${i}.expectedViews`] = tr(`Creatorul nr. ${i + 1}: completează ținta de vizualizări.`, `Creator no. ${i + 1}: fill in the views target.`);
        });
        return out;
    };

    const submit = async (publish: boolean) => {
        setFormError("");
        const empty = missing();
        setErrors(empty);
        if (Object.keys(empty).length) {
            setFormError(tr("Contractul are spații necompletate (marcate cu roșu).", "The agreement has blanks left empty (marked in red)."));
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
            setFormError(Object.keys(fe).length ? tr("Verifică spațiile marcate cu roșu.", "Check the blanks marked in red.") : errorMessage(e));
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
                    {tr("Ofertă nouă", "New offer")} · <span className="text-paper">{tr("devine contract când creatorul o acceptă", "becomes an agreement when the creator accepts it")}</span>
                </p>
                <button ref={closeRef} type="button" onClick={onClose} aria-label={tr("Închide", "Close")} className="grid size-9 place-items-center rounded-full text-lg transition-colors hover:bg-paper/10">
                    ✕
                </button>
            </div>

            <div data-lenis-prevent className="flex-1 overflow-y-auto px-3 pb-6 sm:px-6" onMouseDown={ev => ev.target === ev.currentTarget && onClose()}>
                {/* foaia de contract */}
                <ContractSheet id="contract-title" date={today}>

                    {loadError && <p className="font-sans text-sm text-red-700">{loadError}</p>}

                    <Article n={1} title={tr("Părțile", "The parties")}>
                        <p>
                            <span className="text-midnight/50">1.1.</span> <strong>{brandName}</strong>, {tr("denumit în continuare", "hereinafter")} <em>{tr("„Brandul”", "“the Brand”")}</em>, {tr("și creatorii de conținut enumerați în", "and the content creators listed in")} <strong>{tr("Anexa 1", "Annex 1")}</strong>, {tr("denumiți fiecare", "each hereinafter")} <em>{tr("„Creatorul”", "“the Creator”")}</em>, {tr("au convenit asupra prezentului contract.", "have agreed on this agreement.")}
                        </p>
                    </Article>

                    <Article n={2} title={tr("Obiectul contractului", "Subject of the agreement")}>
                        <p>
                            <span className="text-midnight/50">2.1.</span> {tr("Creatorul realizează și publică conținut pentru campania", "The Creator produces and publishes content for the campaign")}
                            <Blank name="title" label={tr("Numele campaniei", "Campaign name")} value={v.title} onChange={set("title")} error={e("title")} placeholder={tr("numele campaniei", "campaign name")} width="22ch" />, {tr("care promovează produsul", "which promotes the product")}
                            <Blank name="product" label={tr("Produsul promovat", "Promoted product")} value={v.product} onChange={set("product")} error={e("product")} placeholder={tr("produsul", "the product")} width="20ch" />
                            {festivals.length > 0 && (
                                <>
                                    {" "}{tr("în cadrul", "as part of")}
                                    <BlankSelect name="festivalId" value={v.festivalId} onChange={set("festivalId")} error={e("festivalId")} label={tr("Festival", "Festival")}>
                                        <option value="">{tr("niciunui festival", "no festival")}</option>
                                        {festivals.map(f => (
                                            <option key={f.id} value={f.id}>
                                                {tr("festivalului", "the festival")} {f.name}
                                            </option>
                                        ))}
                                    </BlankSelect>
                                </>
                            )}
                            .
                        </p>
                        <div>
                            <p>
                                <span className="text-midnight/50">2.2.</span> {tr("Indicații ale Brandului pentru Creator", "The Brand's guidance for the Creator")} <span className="italic text-midnight/50">({tr("opțional", "optional")})</span>:
                            </p>
                            <textarea
                                name="description"
                                aria-label={tr("Indicații pentru creator", "Guidance for the creator")}
                                rows={3}
                                value={v.description}
                                onChange={ev => set("description")(ev.target.value)}
                                maxLength={4000}
                                placeholder={tr("tonul, ideile, ce să evite…", "the tone, the ideas, what to avoid…")}
                                className="mt-1 w-full resize-y border-0 border-l-2 border-midnight/20 bg-midnight/[0.03] px-4 py-2 font-contract text-[0.95rem] italic leading-7 text-midnight outline-none placeholder:text-midnight/35 focus:border-midnight"
                            />
                        </div>
                        <Notes messages={[e("title"), e("product"), e("festivalId"), e("description")]} />
                    </Article>

                    <Article n={3} title={tr("Durata", "Duration")}>
                        <p>
                            <span className="text-midnight/50">3.1.</span> {tr("Campania se desfășoară de la", "The campaign runs from")}
                            <Blank name="startsAt" label={tr("Începutul campaniei", "Campaign start")} type="datetime-local" value={v.startsAt} onChange={set("startsAt")} error={e("startsAt")} width="23ch" /> {tr("până la", "until")}
                            <Blank name="endsAt" label={tr("Finalul campaniei", "Campaign end")} type="datetime-local" value={v.endsAt} onChange={set("endsAt")} error={e("endsAt")} width="23ch" />.
                        </p>
                        <p className="font-sans text-xs leading-5 text-midnight/50">
                            {tr("Necompletat: campania începe la trimitere și se încheie la ultimul termen din Anexa 1. După trimitere, finalul se poate doar prelungi.", "If left blank: the campaign starts when sent and ends at the last deadline in Annex 1. After sending, the end can only be extended.")}
                        </p>
                        <Notes messages={[e("startsAt"), e("endsAt")]} />
                    </Article>

                    <Article n={4} title={tr("Conținutul clipurilor", "Content of the clips")}>
                        <p>
                            <span className="text-midnight/50">4.1.</span> {tr("Fiecare clip publicat de Creator va respecta următoarele cerințe, verificate automat de BrandScope, cu secunda și imaginea în care apar:", "Each clip published by the Creator will meet the following requirements, checked automatically by BrandScope, with the second and frame where they appear:")}
                        </p>
                        <ol className="flex flex-col gap-1 pl-2">
                            {requirements.map((r, i) => (
                                <li key={i} className="flex flex-wrap items-baseline gap-x-1">
                                    <span className="text-midnight/50">{String.fromCharCode(97 + i)})</span>
                                    <Blank
                                        name={`requirements.${i}.text`} label={tr(`Cerința ${i + 1}`, `Requirement ${i + 1}`)}
                                        value={r.text}
                                        onChange={text => setReq(i, { text })}
                                        error={e(`requirements.${i}.text`)}
                                        placeholder={tr("ex. spune numele brandului", "e.g. say the brand name")}
                                        width="min(30ch, 100%)"
                                    />
                                    <span className="text-midnight/50">—</span>
                                    <BlankSelect name={`requirements.${i}.type`} value={r.type} onChange={type => setReq(i, { type: type as RequirementType })} label={tr("Tipul cerinței", "Requirement type")}>
                                        {requirementTypes.map(o => (
                                            <option key={o.value} value={o.value}>
                                                {REQUIREMENT_LABEL[o.value] ?? o.label.toLowerCase()}
                                            </option>
                                        ))}
                                    </BlankSelect>
                                    <button type="button" onClick={() => setRequirements(prev => prev.filter((_, j) => j !== i))} className="ml-1 font-sans text-xs text-midnight/40 hover:text-red-700" aria-label={tr(`Șterge cerința ${i + 1}`, `Delete requirement ${i + 1}`)}>
                                        {tr("șterge", "delete")}
                                    </button>
                                </li>
                            ))}
                        </ol>
                        <button type="button" onClick={() => setRequirements(prev => [...prev, { text: "", type: "OTHER" }])} className={`${addLink} self-start`}>
                            {tr("+ adaugă o cerință", "+ add a requirement")}
                        </button>
                        <Notes messages={reqErrors} />
                    </Article>

                    <Article n={5} title={tr("Promovarea", "Promotion")}>
                        <p>
                            <span className="text-midnight/50">5.1.</span> {tr("Creatorul menționează codul de reducere", "The Creator mentions the discount code")}
                            <Blank name="discountCode" label={tr("Codul de reducere", "Discount code")} value={v.discountCode} onChange={value => set("discountCode")(value.toUpperCase())} error={e("discountCode")} placeholder={tr("ex. BEACH20", "e.g. BEACH20")} width="12ch" />
                            {tr("și trimite publicul către", "and sends the audience to")}
                            <Blank name="targetUrl" label={tr("Linkul spre ofertă", "Link to the offer")} type="url" value={v.targetUrl} onChange={set("targetUrl")} error={e("targetUrl")} placeholder="https://…" width="24ch" />
                            , {tr("prin linkul scurt personal pe care îl primește la acceptare.", "through the personal short link they receive on acceptance.")}
                        </p>
                        <Notes messages={[e("discountCode"), e("targetUrl")]} />
                    </Article>

                    <Article n={6} title={tr("Valoarea contractului", "Value of the agreement")}>
                        <p>
                            <span className="text-midnight/50">6.1.</span> {tr("Bugetul total al campaniei este de", "The total campaign budget is")}
                            <Blank name="budget" label={tr("Bugetul total, în lei", "Total budget, in lei")} inputMode="decimal" value={v.budget} onChange={set("budget")} error={e("budget")} placeholder="0" width="10ch" />
                            {tr("lei, din care onorariile creatorilor din Anexa 1 însumează", "lei, of which the creators' fees in Annex 1 add up to")} <strong>{lei(totalFees)} lei</strong>.
                        </p>
                        <p>
                            <span className="text-midnight/50">6.2.</span> {tr("Pentru comparația din rapoarte, costul reclamelor plătite se consideră", "For the comparison in the reports, the cost of paid ads is taken as")}
                            <Blank name="cpm" label={tr("Costul la 1.000 de afișări, în lei", "Cost per 1,000 impressions, in lei")} inputMode="decimal" value={v.cpm} onChange={set("cpm")} error={e("cpm")} width="6ch" />
                            {tr("lei la 1.000 de afișări.", "lei per 1,000 impressions.")}
                        </p>
                        <Notes messages={[e("budget"), e("cpm")]} />
                    </Article>

                    <Article n={7} title={tr("Acceptarea și rapoartele", "Acceptance and reports")}>
                        <p>
                            <span className="text-midnight/50">7.1.</span> {tr("Oferta devine contract în momentul în care Creatorul o acceptă din contul său BrandScope. Creatorul are la dispoziție 72 de ore pentru răspuns, dar nu mai mult decât termenul din Anexa 1.", "The offer becomes an agreement when the Creator accepts it from their BrandScope account. The Creator has 72 hours to reply, but no longer than the deadline in Annex 1.")}
                        </p>
                        <p>
                            <span className="text-midnight/50">7.2.</span> {tr("După acceptare, termenii nu se mai modifică. Rezultatele fiecărei postări se raportează automat la 24 de ore și la 7 zile de la publicare.", "After acceptance, the terms can no longer be changed. The results of each post are reported automatically at 24 hours and at 7 days after publication.")}
                        </p>
                    </Article>

                    {/* Anexa 1: creatorii și ce livrează fiecare */}
                    <section className="flex flex-col gap-4 border-t border-midnight/20 pt-8">
                        <AnnexTitle />
                        {errors.deliverables && <Notes messages={[errors.deliverables]} />}
                        {rows.map((r, i) => (
                            <div key={i} className="relative border border-midnight/15 bg-white/60 px-5 py-4 text-[0.95rem] leading-[2.2]">
                                <div className="flex items-center justify-between gap-3">
                                    <p className="font-sans text-xs font-semibold uppercase tracking-widest text-midnight/50">{tr("Creatorul nr.", "Creator no.")} {i + 1}</p>
                                    {rows.length > 1 && (
                                        <button type="button" onClick={() => setRows(prev => prev.filter((_, j) => j !== i))} className="font-sans text-xs text-midnight/40 hover:text-red-700">
                                            {tr("scoate", "remove")}
                                        </button>
                                    )}
                                </div>
                                <p>
                                    <BlankSelect name={`deliverables.${i}.creatorId`} value={r.creatorId} onChange={creatorId => setRow(i, { creatorId })} error={e(`deliverables.${i}.creatorId`)} label={tr("Creatorul", "The Creator")}>
                                        <option value="">{tr("alege creatorul", "choose the creator")}</option>
                                        {creators.map(c => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}
                                                {c.niche ? ` (${c.niche})` : ""}
                                            </option>
                                        ))}
                                    </BlankSelect>
                                    {tr("se obligă să publice", "undertakes to publish")}
                                    {r.slots.map((s, k) => (
                                        <span key={k} className="whitespace-nowrap">
                                            {k > 0 && (k === r.slots.length - 1 ? tr(" și", " and") : ",")}
                                            <Blank
                                                name={`deliverables.${i}.slots.${k}.count`} label={tr("Numărul de clipuri", "Number of clips")}
                                                inputMode="numeric"
                                                value={s.count}
                                                onChange={count => setRow(i, { slots: r.slots.map((x, m) => (m === k ? { ...x, count } : x)) })}
                                                width="4ch"
                                            />
                                            {Number(s.count) === 1 ? tr("clip", "clip") : tr("clipuri", "clips")} {tr("pe", "on")}
                                            <BlankSelect
                                                name={`deliverables.${i}.slots.${k}.platform`}
                                                value={s.platform}
                                                onChange={platform => setRow(i, { slots: r.slots.map((x, m) => (m === k ? { ...x, platform: platform as Platform } : x)) })}
                                                label={tr("Platformă", "Platform")}
                                            >
                                                {platforms.map(o => (
                                                    <option key={o.value} value={o.value}>
                                                        {PLATFORM_LABEL[o.value as Platform] ?? o.label}
                                                    </option>
                                                ))}
                                            </BlankSelect>
                                            {r.slots.length > 1 && (
                                                <button type="button" onClick={() => setRow(i, { slots: r.slots.filter((_, m) => m !== k) })} className="font-sans text-xs text-midnight/40 hover:text-red-700" aria-label={tr("Șterge platforma", "Delete platform")}>
                                                    ✕
                                                </button>
                                            )}
                                        </span>
                                    ))}
                                    , {tr("până la", "by")}
                                    <Blank name={`deliverables.${i}.deadline`} label={tr(`Termenul creatorului ${i + 1}`, `Creator ${i + 1} deadline`)} type="datetime-local" value={r.deadline} onChange={deadline => setRow(i, { deadline })} error={e(`deliverables.${i}.deadline`)} width="23ch" />, {tr("pentru un onorariu de", "for a fee of")}
                                    <Blank name={`deliverables.${i}.fee`} label={tr(`Onorariul creatorului ${i + 1}, în lei`, `Creator ${i + 1} fee, in lei`)} inputMode="decimal" value={r.fee} onChange={fee => setRow(i, { fee })} error={e(`deliverables.${i}.fee`)} placeholder="0" width="9ch" />
                                    {tr("lei, cu o țintă de", "lei, with a target of")}
                                    <Blank name={`deliverables.${i}.expectedViews`} label={tr(`Ținta de vizualizări a creatorului ${i + 1}`, `Creator ${i + 1} views target`)} inputMode="numeric" value={r.expectedViews} onChange={expectedViews => setRow(i, { expectedViews })} error={e(`deliverables.${i}.expectedViews`)} placeholder="0" width="10ch" />
                                    {tr("vizualizări.", "views.")}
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
                                        {tr("+ încă o platformă", "+ one more platform")}
                                    </button>
                                )}
                                <Notes messages={rowErrors(i)} />
                            </div>
                        ))}
                        <button type="button" onClick={() => setRows(prev => [...prev, emptyRow()])} className={`${addLink} self-center`}>
                            {tr("+ adaugă un creator", "+ add a creator")}
                        </button>
                    </section>

                    <Signatures
                        brand={{ name: brandName, note: tr("semnat electronic la trimiterea ofertei", "signed electronically when the offer is sent"), signed: true }}
                        creator={{ name: tr("în așteptare", "pending"), note: tr("semnează prin acceptare, din contul BrandScope", "signs by acceptance, from their BrandScope account"), signed: false }}
                    />
                </ContractSheet>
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
                        {saving === "draft" ? tr("Se salvează…", "Saving…") : tr("Salvează ciorna", "Save draft")}
                    </button>
                    <button
                        type="button"
                        disabled={!!saving || !form}
                        onClick={() => void submit(true)}
                        className="h-11 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                        {saving === "publish" ? tr("Se trimite…", "Sending…") : tr("Semnează și trimite oferta", "Sign and send the offer")}
                    </button>
                </div>
            </div>
        </div>
    );
}
