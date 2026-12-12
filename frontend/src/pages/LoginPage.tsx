import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "../components/auth/AuthShell";
import Field from "../components/auth/Field";
import { isEmail, login } from "../lib/auth";

export default function LoginPage() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
    const [loading, setLoading] = useState(false);
    const [note, setNote] = useState("");

    const onSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const next: typeof errors = {};
        if (!isEmail(email)) next.email = "Introdu o adresă de email validă.";
        if (!password) next.password = "Introdu parola.";
        setErrors(next);
        setNote("");
        if (Object.keys(next).length) return;

        setLoading(true);
        await login({ email: email.trim(), password });
        setLoading(false);
        setNote("Autentificare simulată: formularul nu e conectat încă la server.");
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
                <Field label="Email" name="email" type="email" value={email} onChange={v => { setEmail(v); setErrors(e => ({ ...e, email: undefined })); }} error={errors.email} autoComplete="email" autoFocus />
                <Field label="Parolă" name="password" type="password" value={password} onChange={v => { setPassword(v); setErrors(e => ({ ...e, password: undefined })); }} error={errors.password} autoComplete="current-password" />
                <div className="-mt-2 flex justify-end">
                    <Link to="/forgot-password" className="text-sm text-paper/60 underline underline-offset-4 transition-colors hover:text-accent">
                        Ai uitat parola?
                    </Link>
                </div>
                <SubmitButton loading={loading}>Intră în cont</SubmitButton>
                {note && <p className="text-sm text-paper/50">{note}</p>}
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
