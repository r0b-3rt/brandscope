import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "../components/auth/AuthShell";
import Field from "../components/auth/Field";
import FormAlert from "../components/auth/FormAlert";
import { ApiError, errorMessage, fieldErrors } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { isEmail, login, resendVerification } from "../lib/auth";

export default function LoginPage() {
    const navigate = useNavigate();
    const { user, loading: checking, setUser } = useAuth();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
    const [formError, setFormError] = useState("");
    const [unverified, setUnverified] = useState(false); // parola e corectă, dar emailul nu e confirmat
    const [resent, setResent] = useState("");
    const [loading, setLoading] = useState(false);

    // cine e deja autentificat nu mai are ce căuta aici
    if (!checking && user) return <Navigate to="/cont" replace />;

    const onSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const next: typeof errors = {};
        if (!isEmail(email)) next.email = "Introdu o adresă de email validă.";
        if (!password) next.password = "Introdu parola.";
        setErrors(next);
        setFormError("");
        setUnverified(false);
        setResent("");
        if (Object.keys(next).length) return;

        setLoading(true);
        try {
            const me = await login(email.trim(), password);
            setUser(me);
            navigate("/cont", { replace: true });
        } catch (err) {
            if (err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED") setUnverified(true);
            const fields = fieldErrors(err);
            if (Object.keys(fields).length) setErrors(fields);
            else setFormError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    const onResend = async () => {
        setResent("");
        try {
            const r = await resendVerification(email.trim());
            setResent(r.message);
        } catch (err) {
            setFormError(errorMessage(err));
        }
    };

    return (
        <AuthShell other={{ label: "Creează cont", to: "/signup/influencer" }}>
            <div className="flex flex-col gap-2">
                <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                    Intră în cont<span className="text-accent">.</span>
                </h1>
                <p className="text-base text-paper/60">Bine ai revenit. Folosește emailul și parola contului tău.</p>
            </div>

            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
                <Field
                    label="Email"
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
                    label="Parolă"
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
                        Ai uitat parola?
                    </Link>
                </div>

                {formError && <FormAlert>{formError}</FormAlert>}
                {unverified && (
                    <div className="flex flex-col gap-2 text-sm text-paper/60">
                        <button type="button" onClick={onResend} className={`${linkClass} w-fit text-left`}>
                            Retrimite emailul de confirmare
                        </button>
                        {resent && <FormAlert tone="info">{resent}</FormAlert>}
                    </div>
                )}

                <SubmitButton loading={loading}>Intră în cont</SubmitButton>
            </form>

            <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                <p>
                    Nu ai cont?{" "}
                    <Link to="/signup/influencer" className={linkClass}>
                        Creează cont
                    </Link>
                </p>
                <p>
                    Conturile de festival le creăm noi.{" "}
                    <a href="mailto:brandscope2026@gmail.com" className={linkClass}>
                        Scrie-ne
                    </a>
                </p>
            </div>
        </AuthShell>
    );
}
