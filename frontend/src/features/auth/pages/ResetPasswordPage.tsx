import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "@/features/auth/components/AuthShell";
import Field from "@/features/auth/components/Field";
import PasswordRules, { passwordOk } from "@/features/auth/components/PasswordRules";
import FormAlert from "@/features/auth/components/FormAlert";
import { ApiError, fieldErrors } from "@/shared/lib/api";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { useAuth } from "@/features/auth/AuthContext";
import { PASSWORD_MIN, checkResetToken, resetPassword } from "@/features/auth/auth";

type State = { kind: "checking" } | { kind: "ready"; email: string } | { kind: "invalid"; message: string };

// Pagina din linkul „Ai uitat parola”: /reset-password?token=…  Alegi o parolă nouă și intri direct în cont.
export default function ResetPasswordPage() {
    const { t, apiError } = useI18n();
    const [params] = useSearchParams();
    const token = params.get("token") ?? "";
    const navigate = useNavigate();
    const { setUser } = useAuth();

    const [state, setState] = useState<State>(token ? { kind: "checking" } : { kind: "invalid", message: "" });
    const check = useRef<Promise<{ email: string }> | null>(null);

    useEffect(() => {
        if (!token) return;
        let alive = true;
        check.current ??= checkResetToken(token);
        check.current
            .then(r => alive && setState({ kind: "ready", email: r.email }))
            .catch(err => alive && setState({ kind: "invalid", message: apiError(err) }));
        return () => {
            alive = false;
        };
    }, [token]);

    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [formError, setFormError] = useState("");
    const [loading, setLoading] = useState(false);

    const onSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setFormError("");
        if (password.length < PASSWORD_MIN) return setError(t.auth.passwordMin(PASSWORD_MIN));
        if (!passwordOk(password)) return setError(t.auth.rulesNote);
        setError("");
        setLoading(true);
        try {
            const me = await resetPassword(token, password);
            setUser(me);
            navigate("/", { replace: true });
        } catch (err) {
            if (err instanceof ApiError && err.code === "INVALID_TOKEN") setState({ kind: "invalid", message: apiError(err) });
            else {
                const fields = fieldErrors(err);
                if (fields.password) setError(fields.password);
                else setFormError(apiError(err));
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell other={{ label: t.auth.loginLink, to: "/login" }}>
            {state.kind === "checking" && (
                <div className="flex flex-col gap-2">
                    <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                        {t.auth.checking}<span className="text-accent">…</span>
                    </h1>
                    <p className="text-base text-paper/60">{t.reset.checkingText}</p>
                </div>
            )}

            {state.kind === "ready" && (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            {t.reset.title}<span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">
                            {t.reset.subtitle(state.email).before}<span className="text-paper">{state.email}</span>{t.reset.subtitle(state.email).after}
                        </p>
                    </div>
                    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
                        <Field
                            label={t.reset.newPassword}
                            name="password"
                            type="password"
                            value={password}
                            onChange={v => {
                                setPassword(v);
                                setError("");
                            }}
                            error={error}
                            autoComplete="new-password"
                            autoFocus
                        />
                        <PasswordRules password={password} highlight={!!error} />
                        {formError && <FormAlert>{formError}</FormAlert>}
                        <SubmitButton loading={loading}>{t.reset.save}</SubmitButton>
                    </form>
                </>
            )}

            {state.kind === "invalid" && (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            {t.reset.errorTitle}<span className="text-accent">.</span>
                        </h1>
                        <FormAlert>{state.message || t.errors.invalidLink}</FormAlert>
                    </div>
                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <Link to="/forgot-password" className={linkClass}>
                            {t.reset.requestNew}
                        </Link>
                    </div>
                </>
            )}
        </AuthShell>
    );
}
