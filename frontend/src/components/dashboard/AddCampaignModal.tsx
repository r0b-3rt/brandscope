import { useEffect, useRef, useState } from "react";

// Campaniile nu le creează influencerul: le creează sponsorul și i le alocă. Fereastra explică asta și arată ce poate face.
export default function AddCampaignModal({ email, onClose }: { email: string; onClose: () => void }) {
    const closeRef = useRef<HTMLButtonElement>(null);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        closeRef.current?.focus();
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(email);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
        } catch {
            /* clipboard indisponibil: emailul rămâne vizibil, se poate copia manual */
        }
    };

    return (
        <div className="fixed inset-0 z-50 grid place-items-center bg-midnight/80 p-4 backdrop-blur-sm" onMouseDown={e => e.target === e.currentTarget && onClose()}>
            <div role="dialog" aria-modal="true" aria-labelledby="add-title" className="flex w-full max-w-md flex-col gap-5 rounded-3xl border border-paper/15 bg-page p-6 text-paper shadow-2xl sm:p-8">
                <div className="flex items-start justify-between gap-4">
                    <h2 id="add-title" className="text-xl font-bold">
                        Adaugă o campanie
                    </h2>
                    <button ref={closeRef} type="button" onClick={onClose} aria-label="Închide" className="grid size-9 place-items-center rounded-full text-lg transition-colors hover:bg-paper/10">
                        ✕
                    </button>
                </div>

                <p className="text-sm text-paper/70">
                    Campaniile le creează sponsorii, iar ei ți le alocă. Ca să primești una, dă-i sponsorului emailul contului tău. Imediat
                    ce te adaugă, campania apare în dashboard.
                </p>

                <div className="flex items-center justify-between gap-3 rounded-2xl bg-paper/5 px-4 py-3">
                    <span className="truncate text-sm font-semibold">{email}</span>
                    <button type="button" onClick={copy} className="shrink-0 rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-midnight transition-opacity hover:opacity-90">
                        {copied ? "Copiat" : "Copiază"}
                    </button>
                </div>

                <p className="text-sm text-paper/60">
                    Nu cunoști un sponsor?{" "}
                    <a href="mailto:brandscope2026@gmail.com" className="font-medium text-paper underline underline-offset-4">
                        Scrie-ne
                    </a>
                    , iar echipa te ajută.
                </p>
            </div>
        </div>
    );
}
