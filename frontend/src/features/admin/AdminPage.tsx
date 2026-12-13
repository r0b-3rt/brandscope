import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import Card, { CardLabel } from "@/shared/components/Card";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import SponsorShell from "@/shared/layout/SponsorShell";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { errorMessage } from "@/shared/lib/api";
import { formatDayLong } from "@/shared/lib/format";
import { createFestival, getAdminFestivals, resendActivation } from "@/features/admin/admin";
import type { AdminFestival } from "@/features/admin/admin";

// Panoul echipei BrandScope: aici se creează festivalurile (nu au înscriere publică).
// Festivalul primește un admin, care își alege parola din linkul de pe email și își adaugă apoi singur colegii.

const input = "h-11 w-full rounded-xl border border-paper/20 bg-paper/5 px-3 text-sm outline-none focus:border-accent";
const primary = "h-11 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90 disabled:opacity-50";

export default function AdminPage() {
    useI18n();
    const [festivals, setFestivals] = useState<AdminFestival[] | null>(null);
    const [error, setError] = useState("");
    const [form, setForm] = useState({ name: "", adminEmail: "", startsAt: "", endsAt: "" });
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");

    const load = useCallback(async () => {
        try {
            setFestivals(await getAdminFestivals());
        } catch (e) {
            setError(errorMessage(e));
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true);
        setMessage("");
        try {
            const r = await createFestival({
                name: form.name.trim(), adminEmail: form.adminEmail.trim(),
                startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
                endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
            });
            setMessage(r.activationLink
                ? tr(`„${r.organizationName}” creat. Linkul de activare (email neconfigurat): ${r.activationLink}`, `“${r.organizationName}” created. Activation link (no email configured): ${r.activationLink}`)
                : tr(`„${r.organizationName}” creat. Am trimis linkul de activare pe ${r.email}.`, `“${r.organizationName}” created. Activation link sent to ${r.email}.`));
            setForm({ name: "", adminEmail: "", startsAt: "", endsAt: "" });
            await load();
        } catch (err) {
            setMessage(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const resend = async (f: AdminFestival) => {
        try {
            const r = await resendActivation(f.id);
            window.alert(r.activationLink ?? tr(`Link nou trimis pe ${r.email}.`, `New link sent to ${r.email}.`));
        } catch (err) {
            window.alert(errorMessage(err));
        }
    };

    if (!festivals && !error) return <FullDashboardSkeleton />;

    return (
        <SponsorShell title={tr("Festivaluri", "Festivals")} subtitle={tr("Panoul echipei BrandScope", "BrandScope team panel")} roleLabel="Admin">
            {error && (
                <Card>
                    <p role="alert" className="text-sm text-red-300">{error}</p>
                </Card>
            )}

            <Card className="flex flex-col gap-3">
                <CardLabel>{tr("Festival nou", "New festival")}</CardLabel>
                <form onSubmit={submit} className="grid gap-3 md:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-xs text-paper/60">
                        {tr("Numele festivalului", "Festival name")}
                        <input required minLength={2} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Beach, Please!" className={input} />
                    </label>
                    <label className="flex flex-col gap-1.5 text-xs text-paper/60">
                        {tr("Emailul adminului festivalului", "Festival admin email")}
                        <input required type="email" value={form.adminEmail} onChange={e => setForm({ ...form, adminEmail: e.target.value })} placeholder="organizare@festival.ro" className={input} />
                    </label>
                    <label className="flex flex-col gap-1.5 text-xs text-paper/60">
                        {tr("Începe (opțional)", "Starts (optional)")}
                        <input type="datetime-local" value={form.startsAt} onChange={e => setForm({ ...form, startsAt: e.target.value })} className={input} />
                    </label>
                    <label className="flex flex-col gap-1.5 text-xs text-paper/60">
                        {tr("Se termină (opțional)", "Ends (optional)")}
                        <input type="datetime-local" value={form.endsAt} onChange={e => setForm({ ...form, endsAt: e.target.value })} className={input} />
                    </label>
                    <div className="flex flex-wrap items-center gap-3 md:col-span-2">
                        <button type="submit" disabled={busy} className={primary}>
                            {busy ? tr("Se creează…", "Creating…") : tr("Creează festivalul", "Create festival")}
                        </button>
                        <p className="text-xs text-paper/50">{tr("Adminul festivalului primește un link pe email (7 zile) și își alege singur parola.", "The festival admin gets an email link (7 days) and chooses their own password.")}</p>
                    </div>
                    {message && <p className="break-all text-sm text-paper/80 md:col-span-2">{message}</p>}
                </form>
            </Card>

            <Card className="flex flex-col gap-3">
                <CardLabel>{tr(`Toate festivalurile (${festivals?.length ?? 0})`, `All festivals (${festivals?.length ?? 0})`)}</CardLabel>
                {festivals?.length === 0 ? (
                    <p className="text-sm text-paper/50">{tr("Încă nu există niciun festival.", "No festival yet.")}</p>
                ) : (
                    <ul className="flex flex-col divide-y divide-paper/10">
                        {festivals?.map(f => {
                            const owner = f.members.find(m => m.role === "OWNER");
                            return (
                                <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                                    <div className="min-w-0">
                                        <p className="font-semibold">{f.name}</p>
                                        <p className="text-xs text-paper/50">
                                            {f.startsAt ? formatDayLong(f.startsAt) : "–"} – {f.endsAt ? formatDayLong(f.endsAt) : "–"} · {owner?.email ?? tr("fără admin", "no admin")} ·{" "}
                                            {tr(`${f.members.length} membri`, `${f.members.length} members`)}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${owner?.activated ? "bg-accent/15 text-accent" : "bg-paper/10 text-paper/60"}`}>
                                            {owner?.activated ? tr("activat", "activated") : tr("așteaptă activarea", "awaiting activation")}
                                        </span>
                                        {owner && !owner.activated && (
                                            <button type="button" onClick={() => void resend(f)} className="h-10 rounded-full border border-paper/20 px-4 text-sm font-medium hover:border-accent">
                                                {tr("Trimite linkul din nou", "Resend link")}
                                            </button>
                                        )}
                                        <Link to={`/cont/live/${f.id}`} className="h-10 rounded-full border border-paper/20 px-4 py-2.5 text-sm font-medium hover:border-accent">
                                            Live →
                                        </Link>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Card>
        </SponsorShell>
    );
}
