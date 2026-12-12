import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/shared/i18n/LanguageContext";

// Câte un link de „scrie mesaj” pentru fiecare serviciu de email: se deschide direct fereastra de compunere, cu adresa completată.
const options = (email: string, SUBJECT: string, mailApp: string) => {
    const to = encodeURIComponent(email);
    const su = encodeURIComponent(SUBJECT);
    return [
        { label: "Gmail", href: `https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${su}`, external: true },
        { label: "Yahoo Mail", href: `https://compose.mail.yahoo.com/?to=${to}&subject=${su}`, external: true },
        { label: mailApp, href: `mailto:${email}?subject=${su}`, external: false },
    ];
};

// Emailul de contact: la click se deschide un mic meniu, ca să scrii direct din Gmail sau Yahoo.
export default function EmailMenu({ email }: { email: string }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const box = useRef<HTMLDivElement>(null);

    // se închide la click în afară sau la Escape
    useEffect(() => {
        if (!open) return;
        const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
        document.addEventListener("pointerdown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("pointerdown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    return (
        <div ref={box} className="relative">
            <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen(o => !o)}
                className="font-heading text-[clamp(0.9rem,4.6vw,1.125rem)] font-bold underline decoration-2 underline-offset-4 transition-colors hover:text-accent sm:text-3xl"
            >
                {email}
            </button>

            {open && (
                <div
                    role="menu"
                    aria-label={t.email.menuLabel}
                    style={{ backgroundImage: "var(--grain)" }}
                    className="fade-in absolute bottom-full right-0 z-20 mb-3 flex w-64 flex-col gap-1 rounded-2xl border border-paper/15 bg-page p-2 text-left lg:right-0"
                >
                    <p className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-widest text-paper/50">{t.email.writeFrom}</p>
                    {options(email, t.email.subject, t.email.mailApp).map(o => (
                        <a
                            key={o.label}
                            role="menuitem"
                            href={o.href}
                            {...(o.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                            onClick={() => setOpen(false)}
                            className="flex items-center justify-between rounded-xl px-3 py-3 text-sm font-medium text-paper transition-colors hover:bg-paper/10 hover:text-accent"
                        >
                            {o.label}
                            <span aria-hidden="true" className="text-accent">↗</span>
                        </a>
                    ))}
                </div>
            )}
        </div>
    );
}
