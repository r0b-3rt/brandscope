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
    autoComplete?: string;
    autoFocus?: boolean;
};

// Câmp de formular: etichetă, input transparent cu margine, eroare dedesubt. Parola are buton Arată/Ascunde.
export default function Field({ label, name, value, onChange, type = "text", error, hint, autoComplete, autoFocus }: Props) {
    const { t } = useI18n();
    const [shown, setShown] = useState(false);
    const isPassword = type === "password";

    return (
        <div className="flex flex-col gap-2">
            <label htmlFor={name} className="text-xs font-medium uppercase tracking-widest text-paper/60">
                {label}
            </label>
            <div className="relative">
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
