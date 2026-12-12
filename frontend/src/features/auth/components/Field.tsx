import { useState } from "react";
import { useI18n } from "@/shared/i18n/LanguageContext";

type Props = {
    label: string;
    name: string;
    value: string;
    onChange: (v: string) => void;
    type?: "text" | "email" | "password";
    error?: string;
    hint?: string;
    /** mesaj mic care apare sub câmp cât timp e în focus (nu mută restul formularului) */
    popHint?: string;
    autoComplete?: string;
    autoFocus?: boolean;
};

// Câmp de formular: etichetă, input transparent cu margine, eroare dedesubt. Parola are buton Arată/Ascunde.
export default function Field({ label, name, value, onChange, type = "text", error, hint, popHint, autoComplete, autoFocus }: Props) {
    const { t } = useI18n();
    const [shown, setShown] = useState(false);
    const [focused, setFocused] = useState(false);
    const isPassword = type === "password";

    return (
        <div className="flex flex-col gap-2">
            <label htmlFor={name} className="text-xs font-medium uppercase tracking-widest text-paper/60">
                {label}
            </label>
            <div className="relative" onFocusCapture={() => setFocused(true)} onBlurCapture={() => setFocused(false)}>
                <input
                    id={name}
                    name={name}
                    type={isPassword && shown ? "text" : type}
                    value={value}
                    autoComplete={autoComplete}
                    autoFocus={autoFocus}
                    aria-invalid={!!error}
                    aria-describedby={error ? `${name}-error` : hint ? `${name}-hint` : undefined}
                    onChange={e => onChange(e.target.value)}
                    className={`h-14 w-full rounded-xl border bg-transparent px-4 text-base text-paper outline-none transition-colors placeholder:text-paper/30 focus:border-accent ${
                        error ? "border-red-400/70" : "border-paper/20"
                    } ${isPassword ? "pr-24" : ""}`}
                />
                {isPassword && (
                    <button
                        type="button"
                        onClick={() => setShown(s => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-medium uppercase tracking-widest text-paper/60 transition-colors hover:text-paper"
                    >
                        {shown ? t.auth.hide : t.auth.show}
                    </button>
                )}
                {popHint && (
                    <div
                        role="status"
                        aria-hidden={!focused || !!error}
                        className={`pointer-events-none absolute left-3 top-full z-10 mt-2 rounded-lg border border-paper/15 bg-page px-3 py-1.5 text-xs font-medium text-paper/80 shadow-xl transition-all duration-200 ${
                            focused && !error ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
                        }`}
                    >
                        {/* săgeata mică spre câmp */}
                        <span aria-hidden="true" className="absolute -top-[5px] left-4 size-2 rotate-45 border-l border-t border-paper/15 bg-page" />
                        {popHint}
                    </div>
                )}
            </div>
            {error ? (
                <p id={`${name}-error`} role="alert" className="text-sm text-red-300">
                    {error}
                </p>
            ) : hint ? (
                <p id={`${name}-hint`} className="text-sm text-paper/50">
                    {hint}
                </p>
            ) : null}
        </div>
    );
}
