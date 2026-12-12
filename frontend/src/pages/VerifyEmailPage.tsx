import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "../components/auth/AuthShell";
import Field from "../components/auth/Field";
import FormAlert from "../components/auth/FormAlert";
import { errorMessage } from "../lib/api";
import { useAuth } from "../lib/AuthContext";
import { isEmail, resendVerification, verifyEmail } from "../lib/auth";
import type { Me } from "../lib/auth";

type State = { kind: "checking" } | { kind: "ok"; me: Me } | { kind: "error"; message: string };

// Pagina din linkul primit pe email: /verify-email?token=…  Confirmă emailul și te intră direct în cont.
export default function VerifyEmailPage() {
    const [params] = useSearchParams();
    const token = params.get("token") ?? "";
    const { setUser } = useAuth();

    const [state, setState] = useState<State>(token ? { kind: "checking" } : { kind: "error", message: "Linkul nu e valid. Cere unul nou." });
    // linkul se poate folosi o singură dată: o cerere, chiar dacă React rulează efectul de două ori (mod dezvoltare)
    const request = useRef<Promise<Me> | null>(null);

    useEffect(() => {
        if (!token) return;
        let alive = true;
        request.current ??= verifyEmail(token);
        request.current
            .then(me => {
                if (!alive) return;
                setUser(me);
                setState({ kind: "ok", me });
            })
            .catch(err => alive && setState({ kind: "error", message: errorMessage(err) }));
        return () => {
            alive = false;
        };
    }, [token, setUser]);

    // cere alt link, dacă acesta a expirat
    const [email, setEmail] = useState("");
    const [emailError, setEmailError] = useState("");
    const [sending, setSending] = useState(false);
    const [sentNote, setSentNote] = useState("");
    const onResend = async (e: FormEvent) => {
        e.preventDefault();
        if (!isEmail(email)) return setEmailError("Introdu o adresă de email validă.");
        setEmailError("");
        setSending(true);
        try {
            const r = await resendVerification(email.trim());
            setSentNote(r.message);
        } catch (err) {
            setEmailError(errorMessage(err));
        } finally {
            setSending(false);
        }
    };

    return (
        <AuthShell other={{ label: "Login", to: "/login" }}>
            {state.kind === "checking" && (
                <div className="flex flex-col gap-2">
                    <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                        Se verifică<span className="text-accent">…</span>
                    </h1>
                    <p className="text-base text-paper/60">Confirmăm adresa ta de email.</p>
                </div>
            )}

            {state.kind === "ok" && (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            Email confirmat<span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">
                            Contul <span className="text-paper">{state.me.organization.name}</span> e activ, iar tu ești autentificat.
                        </p>
                    </div>
                    <Link
                        to="/cont"
                        className="inline-flex h-14 w-full items-center justify-center rounded-xl bg-accent px-8 text-base font-semibold text-midnight transition-opacity hover:opacity-90"
                    >
                        Mergi în cont
                    </Link>
                </>
            )}

            {state.kind === "error" && (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            Linkul nu merge<span className="text-accent">.</span>
                        </h1>
                        <FormAlert>{state.message}</FormAlert>
                    </div>

                    {sentNote ? (
                        <FormAlert tone="info">{sentNote}</FormAlert>
                    ) : (
                        <form onSubmit={onResend} noValidate className="flex flex-col gap-5">
                            <Field label="Email" name="email" type="email" value={email} onChange={setEmail} error={emailError} autoComplete="email" />
                            <SubmitButton loading={sending}>Trimite alt link</SubmitButton>
                        </form>
                    )}

                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <p>
                            Ai confirmat deja?{" "}
                            <Link to="/login" className={linkClass}>
                                Intră în cont
                            </Link>
                        </p>
                    </div>
                </>
            )}
        </AuthShell>
    );
}
