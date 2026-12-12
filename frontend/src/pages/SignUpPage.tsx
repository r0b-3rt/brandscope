import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, NavLink, Navigate, useParams } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "../components/auth/AuthShell";
import Field from "../components/auth/Field";
import FormAlert from "../components/auth/FormAlert";
import { errorMessage, fieldErrors } from "../lib/api";
import { PASSWORD_MIN, isEmail, resendVerification, signUp } from "../lib/auth";
import type { Role } from "../lib/auth";

const ROLES: { key: Role; label: string; hint: string; nameLabel: string; nameHint: string }[] = [
    { key: "influencer", label: "Influencer", hint: "Vezi campaniile, ce ai de făcut și cum a mers fiecare clip.", nameLabel: "Nume de creator", nameHint: "Numele sub care apari pe platforme." },
    { key: "sponsor", label: "Sponsor", hint: "Urmărești campaniile, primești rapoarte și cauți influenceri.", nameLabel: "Numele brandului", nameHint: "Numele brandului pe care îl sponsorizezi." },
];

const RESEND_SECONDS = 30;

export default function SignUpPage() {
    const { role } = useParams();
    const current = ROLES.find(r => r.key === role);

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [name, setName] = useState("");
    const [errors, setErrors] = useState<{ organizationName?: string; email?: string; password?: string }>({});
    const [formError, setFormError] = useState("");
    const [loading, setLoading] = useState(false);
    const [verifying, setVerifying] = useState(false); // după creare: pasul „verifică emailul”
    const [cooldown, setCooldown] = useState(0);
    const [resent, setResent] = useState(false);

    // numărătoarea inversă pentru „Retrimite emailul”
    useEffect(() => {
        if (cooldown <= 0) return;
        const t = window.setTimeout(() => setCooldown(c => c - 1), 1000);
        return () => window.clearTimeout(t);
    }, [cooldown]);

    if (!current) return <Navigate to="/signup/influencer" replace />;

    const onSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const next: typeof errors = {};
        if (name.trim().length < 2) next.organizationName = "Numele trebuie să aibă cel puțin 2 caractere.";
        if (!isEmail(email)) next.email = "Introdu o adresă de email validă.";
        if (password.length < PASSWORD_MIN) next.password = `Parola trebuie să aibă cel puțin ${PASSWORD_MIN} caractere.`;
        setErrors(next);
        setFormError("");
        if (Object.keys(next).length) return;

        setLoading(true);
        try {
            await signUp({ role: current.key, email: email.trim(), password, organizationName: name.trim() });
            setVerifying(true);
            setCooldown(RESEND_SECONDS);
        } catch (err) {
            // erorile de validare ale serverului (ex. parolă prea des folosită) apar sub câmpul lor
            const fields = fieldErrors(err);
            if (Object.keys(fields).length) setErrors(fields);
            else setFormError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const onResend = async () => {
        setResent(false);
        setFormError("");
        try {
            await resendVerification(email.trim());
            setResent(true);
            setCooldown(RESEND_SECONDS);
        } catch (err) {
            setFormError(errorMessage(err));
        }
    };

    return (
        <AuthShell other={{ label: "Login", to: "/login" }}>
            {verifying ? (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            Verifică-ți emailul<span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">
                            Ți-am trimis un link de confirmare la <span className="text-paper">{email.trim()}</span>. Apasă pe el
                            ca să-ți activezi contul de {current.label.toLowerCase()}.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onResend}
                        disabled={cooldown > 0}
                        className="inline-flex h-14 w-full items-center justify-center rounded-xl border border-paper/20 px-8 text-base font-medium transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-paper/20"
                    >
                        {cooldown > 0 ? `Retrimite emailul (${cooldown}s)` : "Retrimite emailul"}
                    </button>
                    {resent && <p className="-mt-3 text-sm text-paper/50">Am trimis din nou emailul.</p>}
                    {formError && <FormAlert>{formError}</FormAlert>}

                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <p>
                            Ai confirmat deja?{" "}
                            <Link to="/login" className={linkClass}>
                                Mergi la login
                            </Link>
                        </p>
                        <button type="button" onClick={() => setVerifying(false)} className="w-fit text-left underline underline-offset-4 transition-colors hover:text-accent">
                            Ai greșit emailul? Schimbă-l
                        </button>
                    </div>
                </>
            ) : (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            Creează cont<span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">{current.hint}</p>
                    </div>

                    {/* tipul de cont: Influencer sau Sponsor */}
                    <div role="tablist" aria-label="Tipul de cont" className="grid grid-cols-2 gap-1 rounded-xl border border-paper/15 p-1">
                        {ROLES.map(r => (
                            <NavLink
                                key={r.key}
                                to={`/signup/${r.key}`}
                                role="tab"
                                aria-selected={r.key === current.key}
                                className={({ isActive }) =>
                                    `flex h-11 items-center justify-center rounded-lg text-sm font-medium transition-colors ${
                                        isActive ? "bg-accent text-midnight" : "text-paper/70 hover:text-paper"
                                    }`
                                }
                            >
                                {r.label}
                            </NavLink>
                        ))}
                    </div>

                    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
                        <Field
                            label={current.nameLabel}
                            name="organizationName"
                            value={name}
                            onChange={v => {
                                setName(v);
                                setErrors(e => ({ ...e, organizationName: undefined }));
                            }}
                            error={errors.organizationName}
                            hint={current.nameHint}
                            autoComplete="organization"
                            autoFocus
                        />
                        <Field label="Email" name="email" type="email" value={email} onChange={v => { setEmail(v); setErrors(e => ({ ...e, email: undefined })); }} error={errors.email} autoComplete="email" />
                        <Field
                            label="Parolă"
                            name="password"
                            type="password"
                            value={password}
                            onChange={v => {
                                setPassword(v);
                                setErrors(e => ({ ...e, password: undefined }));
                            }}
                            error={errors.password}
                            hint={`Cel puțin ${PASSWORD_MIN} caractere.`}
                            autoComplete="new-password"
                        />
                        {formError && <FormAlert>{formError}</FormAlert>}
                        <SubmitButton loading={loading}>Creează cont de {current.label.toLowerCase()}</SubmitButton>
                    </form>

                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <p>
                            Ai deja cont?{" "}
                            <Link to="/login" className={linkClass}>
                                Intră în cont
                            </Link>
                        </p>
                        <p>Vei primi un email de confirmare, iar contul se activează după ce îl verifici.</p>
                    </div>
                </>
            )}
        </AuthShell>
    );
}
