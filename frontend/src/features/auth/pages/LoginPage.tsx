import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "@/features/auth/components/AuthShell";
import Field from "@/features/auth/components/Field";
import FormAlert from "@/features/auth/components/FormAlert";
import { ApiError, fieldErrors } from "@/shared/lib/api";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { useAuth } from "@/features/auth/AuthContext";
import { isEmail, login, resendVerification } from "@/features/auth/auth";

export default function LoginPage() {
    const navigate = useNavigate();
    const { t, apiError } = useI18n();
    const { user, loading: checking, setUser } = useAuth();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
    const [formError, setFormError] = useState("");
    const [unverified, setUnverified] = useState(false); // parola e corectă, dar emailul nu e confirmat
    const [resent, setResent] = useState("");
    const [loading, setLoading] = useState(false);

    // cine e deja autentificat nu mai are ce căuta aici
    if (!checking && user) return <Navigate to="/" replace />;

    const onSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const next: typeof errors = {};
        if (!isEmail(email)) next.email = t.auth.validEmail;
        if (!password) next.password = t.auth.enterPassword;
        setErrors(next);
        setFormError("");
        setUnverified(false);
        setResent("");
        if (Object.keys(next).length) return;

        setLoading(true);
        try {
            const me = await login(email.trim(), password);
            setUser(me);
            navigate("/", { replace: true });
        } catch (err) {
            if (err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED") setUnverified(true);
            const fields = fieldErrors(err);
            if (Object.keys(fields).length) setErrors(fields);
            else setFormError(apiError(err));
        } finally {
            setLoading(false);
        }
    };

    const onResend = async () => {
        setResent("");
        try {
            await resendVerification(email.trim());
            setResent(t.auth.resendNote);
        } catch (err) {
            setFormError(apiError(err));
        }
    };

    return (
        <AuthShell other={{ label: t.auth.signUpLink, to: "/signup/influencer" }}>
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                    {t.login.title}<span className="text-accent">.</span>
                </h1>
                <p className="text-base text-paper/60">{t.login.subtitle}</p>
            </div>

            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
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
                    autoFocus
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
                    autoComplete="current-password"
                />
                <div className="-mt-2 flex justify-end">
                    <Link to="/forgot-password" className="text-sm text-paper/60 underline underline-offset-4 transition-colors hover:text-accent">
                        {t.login.forgot}
                    </Link>
                </div>

                {formError && <FormAlert>{formError}</FormAlert>}
                {unverified && (
                    <div className="flex flex-col gap-2 text-sm text-paper/60">
                        <button type="button" onClick={onResend} className={`${linkClass} w-fit text-left`}>
                            {t.login.resend}
                        </button>
                        {resent && <FormAlert tone="info">{resent}</FormAlert>}
                    </div>
                )}

                <SubmitButton loading={loading}>{t.login.submit}</SubmitButton>
            </form>

            <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                <p>
                    {t.login.festival}{" "}
                    <a href="mailto:brandscope2026@gmail.com" className={linkClass}>
                        {t.login.writeUs}
                    </a>
                </p>
            </div>
        </AuthShell>
    );
}
