import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ApiError } from "@/shared/lib/api";
import { setFormatLocale } from "@/shared/lib/format";
import { setTrLang } from "./tr";
import { en } from "./en";
import { ro } from "./ro";
import type { Dict } from "./ro";

export type Lang = "ro" | "en";

const DICTS: Record<Lang, Dict> = { ro, en };
const STORAGE_KEY = "bs_lang";

function initialLang(): Lang {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "en" || saved === "ro" ? saved : "ro"; // implicit: română
}

type I18n = { lang: Lang; setLang: (l: Lang) => void; t: Dict; apiError: (err: unknown) => string };
const Ctx = createContext<I18n | null>(null);

// Limba aleasă, păstrată în browser. Schimbarea ei reface textele din tot site-ul, fără reîncărcare.
export function LanguageProvider({ children }: { children: ReactNode }) {
    const [lang, setLangState] = useState<Lang>(initialLang);
    const t = DICTS[lang];
    setFormatLocale(t.locale);
    setTrLang(lang); // înainte de randare: formatările de dată și număr folosesc limba curentă

    useEffect(() => {
        document.documentElement.lang = lang;
        // textele au altă lungime: scenele fixate la scroll își recalculează pozițiile
        const id = requestAnimationFrame(() => ScrollTrigger.refresh());
        return () => cancelAnimationFrame(id);
    }, [lang]);

    const setLang = useCallback((l: Lang) => {
        localStorage.setItem(STORAGE_KEY, l);
        setLangState(l);
    }, []);

    // Eroarea de la API, în limba curentă. Codurile cunoscute se traduc; mesajele de validare ale backend-ului rămân cum vin.
    const apiError = useCallback(
        (err: unknown) => {
            if (!(err instanceof ApiError)) return t.errors.UNKNOWN;
            const known = t.errors[err.code as keyof typeof t.errors];
            return typeof known === "string" ? known : err.message;
        },
        [t],
    );

    const value = useMemo(() => ({ lang, setLang, t, apiError }), [lang, setLang, t, apiError]);
    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
    const ctx = useContext(Ctx);
    if (!ctx) throw new Error("useI18n trebuie folosit în interiorul <LanguageProvider>");
    return ctx;
}
