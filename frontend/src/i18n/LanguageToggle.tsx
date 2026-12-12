import { useI18n } from "./LanguageContext";
import type { Lang } from "./LanguageContext";

const LANGS: Lang[] = ["ro", "en"];

// RO / EN: doar text, limba activă e albă și îngroșată, cealaltă stinsă. Fără puncte sau pastile colorate.
export default function LanguageToggle({ className = "" }: { className?: string }) {
    const { lang, setLang, t } = useI18n();

    return (
        <div role="group" aria-label={t.langLabel} className={`flex items-center gap-1.5 ${className}`}>
            {LANGS.map((l, i) => (
                <span key={l} className="flex items-center gap-1.5">
                    {i > 0 && (
                        <span aria-hidden="true" className="text-paper/30">
                            /
                        </span>
                    )}
                    <button
                        type="button"
                        lang={l}
                        aria-pressed={lang === l}
                        onClick={() => setLang(l)}
                        className={`uppercase tracking-wide transition-colors ${lang === l ? "font-semibold text-paper" : "text-paper/40 hover:text-paper/80"}`}
                    >
                        {l}
                    </button>
                </span>
            ))}
        </div>
    );
}
