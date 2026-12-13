import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AuthShell, { SubmitButton } from "@/features/auth/components/AuthShell";
import Field from "@/features/auth/components/Field";
import PasswordRules, { passwordOk } from "@/features/auth/components/PasswordRules";
import FormAlert from "@/features/auth/components/FormAlert";
import { ApiError, fieldErrors } from "@/shared/lib/api";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { useAuth } from "@/features/auth/AuthContext";
import { PASSWORD_MIN, activateAccount, checkActivationToken } from "@/features/auth/auth";

type State = { kind: "checking" } | { kind: "ready"; email: string; organization: string } | { kind: "invalid"; message: string };

// Pagina din linkul de activare: /activate?token=…  Conturile create de echipa BrandScope (festival, colegi, admini)
// nu au parolă până aici: persoana își alege parola și intră direct în cont.
export default function ActivatePage() {
    const { t, apiError } = useI18n();
    const [params] = useSearchParams();
    const token = params.get("token") ?? "";
    const navigate = useNavigate();
    const { setUser } = useAuth();

    const [state, setState] = useState<State>(token ? { kind: "checking" } : { kind: "invalid", message: "" });
    const check = useRef<Promise<{ email: string; organization: string }> | null>(null);

    useEffect(() => {
        if (!token) return;
        let alive = true;
        check.current ??= checkActivationToken(token);
        check.current
            .then(r => alive && setState({ kind: "ready", ...r }))
            // un link expirat are mesajul serverului; unul stricat (copiat pe jumătate) primește explicația de mai jos
            .catch(err => alive && setState({ kind: "invalid", message: err instanceof ApiError && err.code === "INVALID_TOKEN" ? apiError(err) : "" }));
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
            const me = await activateAccount(token, password);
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

    const heading = "font-heading text-4xl font-extrabold leading-none tracking-tighter sm:text-5xl";

    return (
        <AuthShell>
            {state.kind === "checking" && (
                <div className="flex flex-col gap-2">
                    <h1 className={heading}>
                        {t.auth.checking}
                        <span className="text-accent">…</span>
                    </h1>
                    <p className="text-base text-paper/60">{tr("Verificăm linkul de activare.", "Checking the activation link.")}</p>
                </div>
            )}

            {state.kind === "ready" && (
                <>
                    <div className="flex flex-col gap-2">
                        <h1 className={heading}>
                            {tr("Activează contul", "Activate your account")}
                            <span className="text-accent">.</span>
                        </h1>
                        <p className="text-base text-paper/60">
                            {tr("Contul ", "The account ")}
                            <span className="text-paper">{state.organization}</span>
                            {tr(" pentru ", " for ")}
                            <span className="text-paper">{state.email}</span>
                            {tr(" e gata. Alege-ți parola și intri direct.", " is ready. Choose your password and you are in.")}
                        </p>
                    </div>
                    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
                        <Field
                            label={tr("Parola ta", "Your password")}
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
                        <SubmitButton loading={loading}>{tr("Activează și intră", "Activate and sign in")}</SubmitButton>
                    </form>
                </>
            )}

            {state.kind === "invalid" && (
                <div className="flex flex-col gap-2">
                    <h1 className={heading}>
                        {tr("Linkul nu mai merge", "This link no longer works")}
                        <span className="text-accent">.</span>
                    </h1>
                    <FormAlert>
                        {state.message ||
                            tr("Linkul de activare lipsește sau a expirat. Cere echipei BrandScope (sau adminului festivalului) un link nou.",
                                "The activation link is missing or has expired. Ask the BrandScope team (or your festival admin) for a new one.")}
                    </FormAlert>
                </div>
            )}
        </AuthShell>
    );
}
