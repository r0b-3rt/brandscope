import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "../components/auth/AuthShell";
import Field from "../components/auth/Field";
import FormAlert from "../components/auth/FormAlert";
import { ApiError, errorMessage, fieldErrors } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { PASSWORD_MIN, checkResetToken, resetPassword } from "../lib/auth";

type State = { kind: "checking" } | { kind: "ready"; email: string } | { kind: "invalid"; message: string };

// Pagina din linkul „Ai uitat parola”: /reset-password?token=…  Alegi o parolă nouă și intri direct în cont.
export default function ResetPasswordPage() {
    const [params] = useSearchParams();
    const token = params.get("token") ?? "";
    const navigate = useNavigate();
    const { setUser } = useAuth();

    const [state, setState] = useState<State>(token ? { kind: "checking" } : { kind: "invalid", message: "Linkul nu e valid. Cere unul nou." });
    const check = useRef<Promise<{ email: string }> | null>(null);

    useEffect(() => {
        if (!token) return;
        let alive = true;
        check.current ??= checkResetToken(token);
        check.current
            .then(r => alive && setState({ kind: "ready", email: r.email }))
            .catch(err => alive && setState({ kind: "invalid", message: errorMessage(err) }));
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
        if (password.length < PASSWORD_MIN) return setError(`Parola trebuie să aibă cel puțin ${PASSWORD_MIN} caractere.`);
        setError("");
        setLoading(true);
        try {
            const me = await resetPassword(token, password);
            setUser(me);
            navigate("/cont", { replace: true });
        } catch (err) {
            if (err instanceof ApiError && err.code === "INVALID_TOKEN") setState({ kind: "invalid", message: err.message });
            else {
                const fields = fieldErrors(err);
                if (fields.password) setError(fields.password);
                else setFormError(errorMessage(err));
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell other={{ label: "Login", to: "/login" }}>
            {state.kind === "checking" && (
                <div className="flex flex-col gap-2">
                    <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                        Se verifică<span className="text-accent">…</span>
                    </h1>
                    <p className="text-base text-paper/60">Verificăm linkul.</p>
                </div>
            )}

            {state.kind === "ready" && (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            Parolă nouă<span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">
                            Alege o parolă nouă pentru <span className="text-paper">{state.email}</span>.
                        </p>
                    </div>
                    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
                        <Field
                            label="Parolă nouă"
                            name="password"
                            type="password"
                            value={password}
                            onChange={v => {
                                setPassword(v);
                                setError("");
                            }}
                            error={error}
                            hint={`Cel puțin ${PASSWORD_MIN} caractere.`}
                            autoComplete="new-password"
                            autoFocus
                        />
                        {formError && <FormAlert>{formError}</FormAlert>}
                        <SubmitButton loading={loading}>Salvează parola</SubmitButton>
                    </form>
                </>
            )}

            {state.kind === "invalid" && (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            Linkul nu merge<span className="text-accent">.</span>
                        </h1>
                        <FormAlert>{state.message}</FormAlert>
                    </div>
                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <Link to="/forgot-password" className={linkClass}>
                            Cere un link nou
                        </Link>
                    </div>
                </>
            )}
        </AuthShell>
    );
}
