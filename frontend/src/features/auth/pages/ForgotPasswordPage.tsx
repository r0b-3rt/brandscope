import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "@/features/auth/components/AuthShell";
import Field from "@/features/auth/components/Field";
import FormAlert from "@/features/auth/components/FormAlert";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { isEmail, requestPasswordReset } from "@/features/auth/auth";

export default function ForgotPasswordPage() {
    const { t, apiError } = useI18n();
    const [email, setEmail] = useState("");
    const [error, setError] = useState("");
    const [formError, setFormError] = useState("");
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);

    const onSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setFormError("");
        if (!isEmail(email)) return setError(t.auth.validEmail);
        setError("");
        setLoading(true);
        try {
            await requestPasswordReset(email.trim());
            setSent(true);
        } catch (err) {
            setFormError(apiError(err));
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell other={{ label: t.auth.loginLink, to: "/login" }}>
            {sent ? (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            {t.forgot.sentTitle}<span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">
                            {t.forgot.sentText(email.trim()).before}
                            <span className="text-paper">{email.trim()}</span>
                            {t.forgot.sentText(email.trim()).after}
                        </p>
                    </div>
                    <p className="text-sm text-paper/50">{t.forgot.sentHint}</p>
                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <Link to="/login" className={linkClass}>
                            {t.forgot.backLogin}
                        </Link>
                    </div>
                </>
            ) : (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            {t.forgot.title}<span className="text-accent">{t.forgot.mark}</span>
                        </h1>
                        <p className="text-base text-paper/60">{t.forgot.subtitle}</p>
                    </div>
                    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
                        <Field
                            label={t.auth.email}
                            name="email"
                            type="email"
                            value={email}
                            onChange={v => {
                                setEmail(v);
                                setError("");
                            }}
                            error={error}
                            autoComplete="email"
                            autoFocus
                        />
                        {formError && <FormAlert>{formError}</FormAlert>}
                        <SubmitButton loading={loading}>{t.forgot.submit}</SubmitButton>
                    </form>
                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <p>
                            {t.forgot.remembered}{" "}
                            <Link to="/login" className={linkClass}>
                                {t.forgot.backLogin}
                            </Link>
                        </p>
                    </div>
                </>
            )}
        </AuthShell>
    );
}
