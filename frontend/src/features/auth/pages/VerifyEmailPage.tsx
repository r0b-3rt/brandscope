import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "@/features/auth/components/AuthShell";
import Field from "@/features/auth/components/Field";
import FormAlert from "@/features/auth/components/FormAlert";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { useAuth } from "@/features/auth/AuthContext";
import { isEmail, resendVerification, verifyEmail } from "@/features/auth/auth";
import type { Me } from "@/features/auth/auth";

type State = { kind: "checking" } | { kind: "ok"; me: Me } | { kind: "error"; message: string };

// Pagina din linkul primit pe email: /verify-email?token=…  Confirmă emailul și te intră direct în cont.
export default function VerifyEmailPage() {
    const { t, apiError } = useI18n();
    const [params] = useSearchParams();
    const token = params.get("token") ?? "";
    const { setUser } = useAuth();

    const [state, setState] = useState<State>(token ? { kind: "checking" } : { kind: "error", message: "" });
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
            .catch(err => alive && setState({ kind: "error", message: apiError(err) }));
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
        if (!isEmail(email)) return setEmailError(t.auth.validEmail);
        setEmailError("");
        setSending(true);
        try {
            await resendVerification(email.trim());
            setSentNote(t.auth.resendNote);
        } catch (err) {
            setEmailError(apiError(err));
        } finally {
            setSending(false);
        }
    };

    return (
        <AuthShell other={{ label: t.auth.loginLink, to: "/login" }}>
            {state.kind === "checking" && (
                <div className="flex flex-col gap-2">
                    <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                        {t.auth.checking}<span className="text-accent">…</span>
                    </h1>
                    <p className="text-base text-paper/60">{t.verify.checkingText}</p>
                </div>
            )}

            {state.kind === "ok" && (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            {t.verify.okTitle}<span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">
                            {t.verify.okText(state.me.organization.name).before}<span className="text-paper">{state.me.organization.name}</span>{t.verify.okText(state.me.organization.name).after}
                        </p>
                    </div>
                    <Link
                        to="/"
                        className="inline-flex h-14 w-full items-center justify-center rounded-xl bg-accent px-8 text-base font-semibold text-midnight transition-opacity hover:opacity-90"
                    >
                        {t.verify.goAccount}
                    </Link>
                </>
            )}

            {state.kind === "error" && (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            {t.verify.errorTitle}<span className="text-accent">.</span>
                        </h1>
                        <FormAlert>{state.message || t.errors.invalidLink}</FormAlert>
                    </div>

                    {sentNote ? (
                        <FormAlert tone="info">{sentNote}</FormAlert>
                    ) : (
                        <form onSubmit={onResend} noValidate className="flex flex-col gap-5">
                            <Field label={t.auth.email} name="email" type="email" value={email} onChange={setEmail} error={emailError} autoComplete="email" />
                            <SubmitButton loading={sending}>{t.verify.sendAnother}</SubmitButton>
                        </form>
                    )}

                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-6 text-sm text-paper/60">
                        <p>
                            {t.verify.alreadyConfirmed}{" "}
                            <Link to="/login" className={linkClass}>
                                {t.verify.goLogin}
                            </Link>
                        </p>
                    </div>
                </>
            )}
        </AuthShell>
    );
}
