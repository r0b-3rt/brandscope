import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "../components/auth/AuthShell";
import Field from "../components/auth/Field";
import FormAlert from "../components/auth/FormAlert";
import { errorMessage } from "../lib/api";
import { isEmail, requestPasswordReset } from "../lib/auth";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const [error, setError] = useState("");
    const [formError, setFormError] = useState("");
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);

    const onSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setFormError("");
        if (!isEmail(email)) return setError("Introdu o adresă de email validă.");
        setError("");
        setLoading(true);
        try {
            await requestPasswordReset(email.trim());
            setSent(true);
        } catch (err) {
            setFormError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    return (
        <AuthShell other={{ label: "Login", to: "/login" }}>
            {sent ? (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            Verifică-ți emailul<span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">
                            Dacă există un cont pentru <span className="text-paper">{email.trim()}</span>, ți-am trimis un link
                            pentru a-ți alege o parolă nouă. Linkul e valabil o oră.
                        </p>
                    </div>
                    <p className="text-sm text-paper/50">Nu l-ai primit? Verifică și în Spam sau încearcă din nou peste câteva minute.</p>
                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <Link to="/login" className={linkClass}>
                            Înapoi la login
                        </Link>
                    </div>
                </>
            ) : (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            Ai uitat parola<span className="text-accent">?</span>
                        </h1>
                        <p className="text-base text-paper/60">Scrie emailul contului și îți trimitem un link pentru o parolă nouă.</p>
                    </div>
                    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
                        <Field
                            label="Email"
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
                        <SubmitButton loading={loading}>Trimite linkul</SubmitButton>
                    </form>
                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <p>
                            Ți-ai amintit?{" "}
                            <Link to="/login" className={linkClass}>
                                Înapoi la login
                            </Link>
                        </p>
                    </div>
                </>
            )}
        </AuthShell>
    );
}
