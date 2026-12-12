import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, useParams } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "@/features/auth/components/AuthShell";
import Field from "@/features/auth/components/Field";
import FormAlert from "@/features/auth/components/FormAlert";
import PasswordRules, { passwordOk } from "@/features/auth/components/PasswordRules";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { fieldErrors } from "@/shared/lib/api";
import type { Role } from "@/features/auth/auth";
import { PASSWORD_MIN, isEmail, resendVerification, signUp } from "@/features/auth/auth";

const ROLE_KEYS: Role[] = ["influencer", "sponsor"];

const RESEND_SECONDS = 30;

export default function SignUpPage() {
    const { role } = useParams();
    const { t, apiError } = useI18n();
    const ROLES = ROLE_KEYS.map(key => ({ key, ...t.signup.roles[key] }));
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
        if (name.trim().length < 2) next.organizationName = t.signup.nameMin;
        if (!isEmail(email)) next.email = t.auth.validEmail;
        if (password.length < PASSWORD_MIN) next.password = t.auth.passwordMin(PASSWORD_MIN);
        else if (!passwordOk(password, email.trim())) next.password = t.auth.rulesNote;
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
            else setFormError(apiError(err));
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
            setFormError(apiError(err));
        }
    };

    return (
        <AuthShell other={{ label: t.auth.loginLink, to: "/login" }}>
            {verifying ? (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            {t.signup.verifyTitle}
                            <span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">
                            {t.signup.verifyText(email.trim(), current.label.toLowerCase()).before}
                            <span className="text-paper">{email.trim()}</span>
                            {t.signup.verifyText(email.trim(), current.label.toLowerCase()).after}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onResend}
                        disabled={cooldown > 0}
                        className="inline-flex h-14 w-full items-center justify-center rounded-xl border border-paper/20 px-8 text-base font-medium transition-colors hover:border-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-paper/20"
                    >
                        {cooldown > 0 ? t.signup.resendIn(cooldown) : t.signup.resendNow}
                    </button>
                    {resent && <p className="-mt-3 text-sm text-paper/50">{t.signup.resent}</p>}
                    {formError && <FormAlert>{formError}</FormAlert>}

                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <p>
                            {t.signup.confirmedAlready}{" "}
                            <Link to="/login" className={linkClass}>
                                {t.signup.goLogin}
                            </Link>
                        </p>
                        <button
                            type="button"
                            onClick={() => setVerifying(false)}
                            className="w-fit text-left underline underline-offset-4 transition-colors hover:text-accent"
                        >
                            {t.signup.wrongEmail}
                        </button>
                    </div>
                </>
            ) : (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            {t.signup.title}
                            <span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">{current.hint}</p>
                    </div>

                    {/* tipul de cont: Influencer sau Sponsor */}
                    <div
                        role="tablist"
                        aria-label={t.signup.accountType}
                        className="grid grid-cols-2 gap-1 rounded-xl border border-paper/15 p-1"
                    >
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
                        <Field
                            label={t.auth.email}
                            name="email"
                            type="email"
                            value={email}
                            onChange={v => {
                                setEmail(v);
                                setErrors(e => ({ ...e, email: undefined }));
                            }}
                            error={errors.email}
                            autoComplete="email"
                        />
                        <Field
                            label={t.auth.password}
                            name="password"
                            type="password"
                            value={password}
                            onChange={v => {
                                setPassword(v);
                                setErrors(e => ({ ...e, password: undefined }));
                            }}
                            error={errors.password}
                            autoComplete="new-password"
                        />
                        <PasswordRules password={password} email={email.trim()} highlight={!!errors.password} />
                        {formError && <FormAlert>{formError}</FormAlert>}
                        <SubmitButton loading={loading}>{t.signup.submit(current.label.toLowerCase())}</SubmitButton>
                    </form>

                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <p>{t.signup.verifyNote}</p>
                    </div>
                </>
            )}
        </AuthShell>
    );
}
