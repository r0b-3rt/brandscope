import { useCallback, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import Card, { CardLabel } from "@/shared/components/Card";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import SponsorShell from "@/shared/layout/SponsorShell";
import { useAuth } from "@/features/auth/AuthContext";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { errorMessage } from "@/shared/lib/api";
import { formatMoney } from "@/shared/lib/format";
import {
    addMember, createStand, getFestivalAccount, getMembers, getStands, rotateSensorKey, searchBrands, setMemberStats,
    updateFestivalAccount, updateStand,
} from "@/features/festival/festival";
import type { FestivalAccount, FestivalMember, SensorSetup, Stand } from "@/features/festival/festival";

// „Standuri și echipă”: datele festivalului, standurile brandurilor (cu senzorul ESP32 al fiecăruia) și colegii.
// Toți membrii văd; doar adminul festivalului (OWNER) modifică.

const input = "h-11 w-full rounded-xl border border-paper/20 bg-paper/5 px-3 text-sm outline-none focus:border-accent";
const primary = "h-11 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90 disabled:opacity-50";
const secondary = "h-10 rounded-full border border-paper/20 px-4 text-sm font-medium transition-colors hover:border-accent disabled:opacity-50";

const toLocalInput = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "");
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
const lei = (bani: number) => String(Math.round(bani) / 100);
const toBani = (v: string) => Math.round(Number(v.replace(",", ".")) * 100);
const serverUrl = () => `${window.location.origin}`;

function Label({ text, children }: { text: string; children: ReactNode }) {
    return (
        <label className="flex flex-col gap-1.5 text-xs text-paper/60">
            {text}
            {children}
        </label>
    );
}

/** Ce se pune în ESP32. Cheia se vede o singură dată. */
function SensorBox({ sensor, standName, onClose }: { sensor: SensorSetup; standName: string; onClose: () => void }) {
    const [copied, setCopied] = useState(false);
    const copy = async (text: string) => {
        await navigator.clipboard.writeText(text).catch(() => undefined);
        setCopied(true);
    };
    const code = `const char* SERVER     = "${serverUrl()}";\nconst char* STAND_ID   = "${sensor.standId}";\nconst char* SENSOR_KEY = "${sensor.key}";`;
    return (
        <Card className="flex flex-col gap-3 border-accent/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-base font-semibold">{tr(`Senzorul pentru „${standName}”`, `Sensor for “${standName}”`)}</p>
                <span className="rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-200">{tr("Cheia se vede o singură dată", "The key is shown only once")}</span>
            </div>
            <p className="text-sm text-paper/70">
                {tr("Copiază cele trei rânduri în codul plăcii ESP32 (esp32/brandscope_sensor.ino), în locul celor existente. Dacă pierzi cheia, generează una nouă.",
                    "Copy these three lines into the ESP32 sketch (esp32/brandscope_sensor.ino), replacing the existing ones. If you lose the key, generate a new one.")}
            </p>
            <pre className="overflow-x-auto rounded-xl bg-midnight p-4 text-xs leading-relaxed text-accent">{code}</pre>
            <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void copy(code)} className={primary}>
                    {copied ? tr("Copiat ✓", "Copied ✓") : tr("Copiază pentru ESP32", "Copy for the ESP32")}
                </button>
                <button type="button" onClick={onClose} className={secondary}>
                    {tr("Am salvat cheia", "I saved the key")}
                </button>
            </div>
        </Card>
    );
}

function NewStand({ onCreated }: { onCreated: (s: Stand & { sensor: SensorSetup }) => void }) {
    const [q, setQ] = useState("");
    const [brands, setBrands] = useState<{ id: string; name: string }[]>([]);
    const [brandId, setBrandId] = useState("");
    const [name, setName] = useState("");
    const [x, setX] = useState("0.5");
    const [y, setY] = useState("0.5");
    const [fee, setFee] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const t = window.setTimeout(() => void searchBrands(q).then(setBrands).catch(() => setBrands([])), 250);
        return () => window.clearTimeout(t);
    }, [q]);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!brandId) return setError(tr("Alege brandul.", "Pick the brand."));
        setBusy(true);
        setError("");
        try {
            const stand = await createStand({ brandId, name: name.trim(), x: Number(x), y: Number(y), ...(fee ? { fee: toBani(fee) } : {}) });
            onCreated(stand);
            setName("");
            setFee("");
            setBrandId("");
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-dashed border-paper/20 p-4">
            <p className="text-sm font-semibold">{tr("Stand nou", "New booth")}</p>
            <div className="grid gap-3 md:grid-cols-2">
                <Label text={tr("Caută brandul", "Search the brand")}>
                    <input value={q} onChange={e => setQ(e.target.value)} placeholder={tr("ex. Cartofiseria", "e.g. Cartofiseria")} className={input} />
                </Label>
                <Label text={tr("Brandul", "Brand")}>
                    <select
                        value={brandId}
                        onChange={e => {
                            setBrandId(e.target.value);
                            if (!name) setName(brands.find(b => b.id === e.target.value)?.name ?? "");
                        }}
                        className={input}
                    >
                        <option value="">{brands.length ? tr("Alege…", "Choose…") : tr("Niciun brand găsit", "No brand found")}</option>
                        {brands.map(b => (
                            <option key={b.id} value={b.id}>
                                {b.name}
                            </option>
                        ))}
                    </select>
                </Label>
                <Label text={tr("Numele standului", "Booth name")}>
                    <input value={name} onChange={e => setName(e.target.value)} required minLength={2} className={input} />
                </Label>
                <Label text={tr("Taxa standului (lei)", "Booth fee (RON)")}>
                    <input value={fee} onChange={e => setFee(e.target.value)} inputMode="decimal" placeholder="0" className={input} />
                </Label>
                <Label text={tr("Poziția pe hartă, stânga → dreapta (0–1)", "Map position, left → right (0–1)")}>
                    <input type="number" step="0.01" min="0" max="1" value={x} onChange={e => setX(e.target.value)} className={input} />
                </Label>
                <Label text={tr("Poziția pe hartă, sus → jos (0–1)", "Map position, top → bottom (0–1)")}>
                    <input type="number" step="0.01" min="0" max="1" value={y} onChange={e => setY(e.target.value)} className={input} />
                </Label>
            </div>
            {error && <p className="text-sm text-red-300">{error}</p>}
            <button type="submit" disabled={busy} className={`${primary} self-start`}>
                {busy ? tr("Se creează…", "Creating…") : tr("Creează standul și cheia ESP32", "Create booth and ESP32 key")}
            </button>
        </form>
    );
}

function StandRow({ stand, owner, onChanged, onKey }: { stand: Stand; owner: boolean; onChanged: (s: Stand) => void; onKey: (s: Stand & { sensor: SensorSetup }) => void }) {
    const [editing, setEditing] = useState(false);
    const [fee, setFee] = useState(lei(stand.fee));
    const [calibration, setCalibration] = useState(String(stand.calibration));
    const [x, setX] = useState(String(stand.x));
    const [y, setY] = useState(String(stand.y));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const online = stand.lastSeenAt && Date.now() - new Date(stand.lastSeenAt).getTime() < 5 * 60_000;

    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        setError("");
        try {
            await action();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <li className="flex flex-col gap-3 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <p className="font-semibold">
                        {stand.name}
                        {stand.brandName && stand.brandName !== stand.name && <span className="font-normal text-paper/50"> · {stand.brandName}</span>}
                    </p>
                    <p className="text-xs text-paper/50">
                        {formatMoney(stand.fee)} · {tr("calibrare", "calibration")} ×{stand.calibration} · {tr("poziție", "position")} {stand.x}, {stand.y}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${online ? "bg-accent/15 text-accent" : "bg-paper/10 text-paper/60"}`}>
                        {online ? tr("senzor online", "sensor online") : stand.lastSeenAt ? tr("senzor offline", "sensor offline") : tr("senzor neconectat", "sensor not connected")}
                    </span>
                    {owner && (
                        <>
                            <button type="button" disabled={busy} onClick={() => setEditing(v => !v)} className={secondary}>
                                {tr("Modifică", "Edit")}
                            </button>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                    if (window.confirm(tr("Cheia veche nu va mai funcționa. Generezi o cheie nouă?", "The old key will stop working. Generate a new key?"))) {
                                        void run(async () => onKey(await rotateSensorKey(stand.id)));
                                    }
                                }}
                                className={secondary}
                            >
                                {tr("Cheie ESP32 nouă", "New ESP32 key")}
                            </button>
                        </>
                    )}
                </div>
            </div>
            {editing && (
                <form
                    onSubmit={e => {
                        e.preventDefault();
                        void run(async () => {
                            onChanged(await updateStand(stand.id, { fee: toBani(fee), calibration: Number(calibration), x: Number(x), y: Number(y) }));
                            setEditing(false);
                        });
                    }}
                    className="grid gap-3 rounded-2xl bg-paper/5 p-4 sm:grid-cols-2 xl:grid-cols-5"
                >
                    <Label text={tr("Taxa (lei)", "Fee (RON)")}>
                        <input value={fee} onChange={e => setFee(e.target.value)} inputMode="decimal" className={input} />
                    </Label>
                    <Label text={tr("Calibrare (× semnale)", "Calibration (× signals)")}>
                        <input type="number" step="0.01" min="0.01" max="100" value={calibration} onChange={e => setCalibration(e.target.value)} className={input} />
                    </Label>
                    <Label text="x (0–1)">
                        <input type="number" step="0.01" min="0" max="1" value={x} onChange={e => setX(e.target.value)} className={input} />
                    </Label>
                    <Label text="y (0–1)">
                        <input type="number" step="0.01" min="0" max="1" value={y} onChange={e => setY(e.target.value)} className={input} />
                    </Label>
                    <div className="flex items-end">
                        <button type="submit" disabled={busy} className={primary}>
                            {tr("Salvează", "Save")}
                        </button>
                    </div>
                    <p className="text-xs text-paper/50 sm:col-span-2 xl:col-span-5">
                        {tr("Calibrarea: numără o dată de mână câți oameni sunt la stand și împarte la ce arată senzorul în același minut.",
                            "Calibration: count the people at the booth by hand once and divide by what the sensor shows in the same minute.")}
                    </p>
                </form>
            )}
            {error && <p className="text-sm text-red-300">{error}</p>}
        </li>
    );
}

export default function FestivalSettingsPage() {
    useI18n();
    const { user } = useAuth();
    const owner = user!.role === "OWNER";
    const [account, setAccount] = useState<FestivalAccount | null>(null);
    const [stands, setStands] = useState<Stand[]>([]);
    const [members, setMembers] = useState<FestivalMember[]>([]);
    const [error, setError] = useState("");
    const [sensor, setSensor] = useState<{ setup: SensorSetup; name: string } | null>(null);

    const load = useCallback(async () => {
        try {
            const [a, s, m] = await Promise.all([getFestivalAccount(), getStands(), getMembers()]);
            setAccount(a);
            setStands(s);
            setMembers(m);
        } catch (e) {
            setError(errorMessage(e));
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);

    // datele festivalului
    const [form, setForm] = useState({ name: "", startsAt: "", endsAt: "", costs: "" });
    useEffect(() => {
        if (account) setForm({ name: account.name, startsAt: toLocalInput(account.startsAt), endsAt: toLocalInput(account.endsAt), costs: lei(account.costs) });
    }, [account]);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState("");
    const saveAccount = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setSaved("");
        try {
            setAccount(await updateFestivalAccount({ name: form.name.trim(), startsAt: fromLocalInput(form.startsAt), endsAt: fromLocalInput(form.endsAt), costs: toBani(form.costs || "0") }));
            setSaved(tr("Salvat ✓", "Saved ✓"));
        } catch (err) {
            setSaved(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    // colegi
    const [email, setEmail] = useState("");
    const [stats, setStats] = useState(true);
    const [memberMsg, setMemberMsg] = useState("");
    const invite = async (e: FormEvent) => {
        e.preventDefault();
        setMemberMsg("");
        try {
            const r = await addMember(email.trim(), stats);
            setMemberMsg(r.activationLink
                ? tr(`Invitație creată. Linkul de activare (fără email configurat): ${r.activationLink}`, `Invitation created. Activation link (no email configured): ${r.activationLink}`)
                : tr(`Am trimis linkul de activare pe ${r.email}.`, `Activation link sent to ${r.email}.`));
            setEmail("");
            setMembers(await getMembers());
        } catch (err) {
            setMemberMsg(errorMessage(err));
        }
    };

    if (!account && !error) return <FullDashboardSkeleton />;

    return (
        <SponsorShell title={tr("Standuri și echipă", "Booths and team")} subtitle={account?.name ?? ""} roleLabel={tr("Festival", "Festival")}>
            {error && (
                <Card>
                    <p role="alert" className="text-sm text-red-300">{error}</p>
                </Card>
            )}
            {!owner && (
                <Card>
                    <p className="text-sm text-paper/70">{tr("Doar adminul festivalului poate face modificări aici. Tu poți vedea standurile și echipa.", "Only the festival admin can make changes here. You can view the booths and the team.")}</p>
                </Card>
            )}

            {sensor && <SensorBox sensor={sensor.setup} standName={sensor.name} onClose={() => setSensor(null)} />}

            {/* standurile */}
            <Card className="flex flex-col gap-3">
                <div>
                    <CardLabel>{tr(`Standuri (${stands.length})`, `Booths (${stands.length})`)}</CardLabel>
                    <p className="mt-1 text-xs text-paper/50">
                        {tr("Fiecare stand are un ESP32 care numără telefoanele din jur și trimite numărul la fiecare minut. De aici vin harta live și efectul postărilor.",
                            "Each booth has an ESP32 that counts nearby phones and sends the number every minute. That feeds the live map and the post effects.")}
                    </p>
                </div>
                {stands.length > 0 && (
                    <ul className="flex flex-col divide-y divide-paper/10">
                        {stands.map(s => (
                            <StandRow
                                key={s.id}
                                stand={s}
                                owner={owner}
                                onChanged={updated => setStands(list => list.map(x => (x.id === updated.id ? updated : x)))}
                                onKey={r => setSensor({ setup: r.sensor, name: r.name })}
                            />
                        ))}
                    </ul>
                )}
                {owner && (
                    <NewStand
                        onCreated={created => {
                            setStands(list => [...list, created].sort((a, b) => a.name.localeCompare(b.name)));
                            setSensor({ setup: created.sensor, name: created.name });
                        }}
                    />
                )}
            </Card>

            <div className="grid gap-5 xl:grid-cols-2">
                {/* datele festivalului */}
                <Card className="flex flex-col gap-3">
                    <CardLabel>{tr("Festivalul", "The festival")}</CardLabel>
                    <form onSubmit={saveAccount} className="grid gap-3 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                            <Label text={tr("Nume", "Name")}>
                                <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} disabled={!owner} className={input} />
                            </Label>
                        </div>
                        <Label text={tr("Începe", "Starts")}>
                            <input type="datetime-local" value={form.startsAt} onChange={e => setForm({ ...form, startsAt: e.target.value })} disabled={!owner} className={input} />
                        </Label>
                        <Label text={tr("Se termină", "Ends")}>
                            <input type="datetime-local" value={form.endsAt} onChange={e => setForm({ ...form, endsAt: e.target.value })} disabled={!owner} className={input} />
                        </Label>
                        <Label text={tr("Costurile festivalului (lei)", "Festival costs (RON)")}>
                            <input value={form.costs} onChange={e => setForm({ ...form, costs: e.target.value })} inputMode="decimal" disabled={!owner} className={input} />
                        </Label>
                        {owner && (
                            <div className="flex items-end gap-3">
                                <button type="submit" disabled={saving} className={primary}>
                                    {tr("Salvează", "Save")}
                                </button>
                                {saved && <span className="text-sm text-paper/60">{saved}</span>}
                            </div>
                        )}
                    </form>
                    <p className="text-xs text-paper/50">{tr("Perioada decide în live dacă festivalul e „în desfășurare”, „urmează” sau „s-a încheiat”.", "The dates decide whether the live view shows the festival as live, upcoming or ended.")}</p>
                </Card>

                {/* echipa */}
                <Card className="flex flex-col gap-3">
                    <CardLabel>{tr(`Echipa (${members.length})`, `Team (${members.length})`)}</CardLabel>
                    <ul className="flex flex-col divide-y divide-paper/10">
                        {members.map(m => (
                            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                                <span>
                                    {m.email}
                                    <span className="ml-2 text-xs text-paper/50">{m.role === "OWNER" ? tr("admin", "admin") : tr("coleg", "colleague")}</span>
                                </span>
                                {m.role === "MEMBER" &&
                                    (owner ? (
                                        <label className="flex items-center gap-2 text-xs text-paper/70">
                                            <input
                                                type="checkbox"
                                                checked={m.canViewStats}
                                                onChange={async e => {
                                                    const updated = await setMemberStats(m.id, e.target.checked).catch(() => null);
                                                    if (updated) setMembers(list => list.map(x => (x.id === m.id ? { ...x, canViewStats: updated.canViewStats } : x)));
                                                }}
                                                className="accent-[var(--color-accent)]"
                                            />
                                            {tr("vede cifrele", "sees the numbers")}
                                        </label>
                                    ) : (
                                        <span className="text-xs text-paper/50">{m.canViewStats ? tr("vede cifrele", "sees the numbers") : tr("fără cifre", "no numbers")}</span>
                                    ))}
                            </li>
                        ))}
                    </ul>
                    {owner && (
                        <form onSubmit={invite} className="flex flex-col gap-2 border-t border-paper/10 pt-3">
                            <p className="text-sm font-semibold">{tr("Adaugă un coleg", "Add a colleague")}</p>
                            <div className="flex flex-wrap gap-2">
                                <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="coleg@festival.ro" className={`${input} min-w-0 flex-1`} />
                                <button type="submit" className={primary}>
                                    {tr("Trimite invitația", "Send invitation")}
                                </button>
                            </div>
                            <label className="flex items-center gap-2 text-xs text-paper/70">
                                <input type="checkbox" checked={stats} onChange={e => setStats(e.target.checked)} className="accent-[var(--color-accent)]" />
                                {tr("poate vedea cifrele (trafic, branduri, profit)", "can see the numbers (traffic, brands, profit)")}
                            </label>
                            {memberMsg && <p className="break-all text-xs text-paper/70">{memberMsg}</p>}
                            <p className="text-xs text-paper/50">{tr("Colegul primește pe email un link și își alege singur parola.", "Your colleague gets a link by email and chooses their own password.")}</p>
                        </form>
                    )}
                </Card>
            </div>
        </SponsorShell>
    );
}
