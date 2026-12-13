import { aimGlow } from "@/shared/lib/cardHover";
import { useI18n } from "./LanguageContext";
import type { Lang } from "./LanguageContext";

const LANGS: Lang[] = ["ro", "en"];

// RO / EN într-un chenar de sticlă, ca butoanele de creare cont (aceeași margine și același arc luminos la hover).
// Doar text: limba activă are fundal ușor și text alb, cealaltă e stinsă. Fără puncte colorate.
export default function LanguageToggle({ className = "", vertical }: { className?: string; vertical?: boolean }) {
    const { lang, setLang, t } = useI18n();

    return (
        <div
            role="group"
            aria-label={t.langLabel}
            onPointerMove={aimGlow}
            className={`magnetic relative inline-flex items-center gap-0.5 rounded-xl ${vertical ? "w-11 flex-col" : "h-9"} border border-white/15 bg-white/5 p-1 text-sm font-medium backdrop-blur-md transition-colors hover:bg-white/10 ${className}`}
        >
            <span aria-hidden="true" className="edge-glow" />
            {LANGS.map(l => (
                <button
                    key={l}
                    type="button"
                    lang={l}
                    aria-pressed={lang === l}
                    onClick={() => setLang(l)}
                    className={`relative rounded-lg uppercase ${vertical ? "h-8 w-full text-xs" : "h-full px-2.5"} tracking-wide transition-colors ${
                        lang === l ? "bg-white/15 font-semibold text-paper" : "text-paper/50 hover:text-paper"
                    }`}
                >
                    {l}
                </button>
            ))}
        </div>
    );
}
