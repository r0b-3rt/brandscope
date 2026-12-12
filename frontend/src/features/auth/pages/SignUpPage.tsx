import type { FormEvent } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import AuthShell, { SubmitButton, linkClass } from "@/features/auth/components/AuthShell";
import Field from "@/features/auth/components/Field";
import SignupCard from "@/features/auth/components/SignupCard";
import FormAlert from "@/features/auth/components/FormAlert";
import { passwordOk } from "@/features/auth/components/PasswordRules";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { fieldErrors } from "@/shared/lib/api";
import type { Role } from "@/features/auth/auth";
import { PASSWORD_MIN, isEmail, resendVerification, signUp } from "@/features/auth/auth";

gsap.registerPlugin(Flip);

const ROLE_KEYS: Role[] = ["influencer", "sponsor"];

const RESEND_SECONDS = 30;

export default function SignUpPage() {
    const { role } = useParams();
    const navigate = useNavigate();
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

    // schimbarea tipului de cont: cele două panouri își schimbă locurile, animat (FLIP: stare înainte, mișcare după)
    const formPanel = useRef<HTMLDivElement>(null);
    const cardPanel = useRef<HTMLDivElement>(null);
    const formInner = useRef<HTMLDivElement>(null);
    const flipState = useRef<Flip.FlipState | null>(null);
    const switchRole = (r: Role) => {
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && formPanel.current && cardPanel.current) {
            flipState.current = Flip.getState([formPanel.current, cardPanel.current]);
        }
        navigate(`/signup/${r}`);
    };
    useLayoutEffect(() => {
        const st = flipState.current;
        if (!st) return;
        flipState.current = null;
        // panourile își schimbă locurile, iar cardul se rotește 180° în același timp (vezi SignupCard); formularul nou apare spre final
        Flip.from(st, { duration: 1.2, ease: "power2.inOut" });
        if (formInner.current) gsap.fromTo(formInner.current, { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.8, delay: 0.45, ease: "power2.out" });
    }, [role]);
    // la schimbarea tipului, câmpurile specifice (numele) pornesc de la zero
    useEffect(() => {
        setName("");
        setErrors({});
        setFormError("");
    }, [role]);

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
        <AuthShell wide={!verifying}>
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
                <div
                    // un singur chenar pentru ambele panouri, ca în design: formularul și cardul cu ilustrație stau înăuntru
                    style={{ backgroundImage: "var(--grain)" }}
                    className="grid gap-3 rounded-3xl border border-paper/15 bg-page p-3 sm:gap-4 sm:p-4 lg:grid-cols-2"
                >
                    <div ref={formPanel} className="flex flex-col gap-6 p-3 sm:p-6">
                    <div key={current.key} ref={formInner} className="flex flex-col gap-6">
                    <div className="flex flex-col gap-2">
                        <h1 className="font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl">
                            {t.signup.title}
                            <span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">{current.hint}</p>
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
                            popHint={t.auth.passwordPop(PASSWORD_MIN)}
                            autoComplete="new-password"
                        />
                        {formError && <FormAlert>{formError}</FormAlert>}
                        <SubmitButton loading={loading}>{t.signup.submit(current.label.toLowerCase())}</SubmitButton>
                        <p className="text-center text-sm text-paper/60">
                            {t.signup.haveAccount}{" "}
                            <Link to="/login" className={linkClass}>
                                {t.auth.loginLink}
                            </Link>
                        </p>
                    </form>
                    </div>
                    </div>
                    <div ref={cardPanel} className={`relative z-10 ${role === "sponsor" ? "lg:order-first" : ""}`}>
                        <SignupCard role={current.key} onSwitch={switchRole} />
                    </div>
                </div>
            )}
        </AuthShell>
    );
}
