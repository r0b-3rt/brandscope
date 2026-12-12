import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import LanguageToggle from "@/shared/i18n/LanguageToggle";
import { useI18n } from "@/shared/i18n/LanguageContext";

export type NavItem = { label: string; href?: string; to?: string };

// Meniul de pe telefon și tabletă: un buton hamburger care deschide un panou pe tot ecranul,
// cu linkurile mari, Login-ul și comutatorul RO / EN. Se randează în <body>, ca să nu fie tăiat de secțiunile cu transformări.
export default function MobileMenu({ items }: { items: NavItem[] }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    // locul butonului hamburger: ✕ se pune exact peste el, ca să nu se mute nimic când se deschide meniul
    const [spot, setSpot] = useState({ top: 24, left: 0, size: 44 });

    const openMenu = () => {
        const r = trigger.current?.getBoundingClientRect();
        if (r) setSpot({ top: r.top, left: r.left, size: r.width });
        setOpen(true);
    };

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
        const mq = window.matchMedia("(min-width: 1024px)");
        const onResize = () => mq.matches && setOpen(false);
        window.addEventListener("keydown", onKey);
        mq.addEventListener("change", onResize);
        return () => {
            window.removeEventListener("keydown", onKey);
            mq.removeEventListener("change", onResize);
        };
    }, [open]);

    const close = () => setOpen(false);

    return (
        <>
            <button
                ref={trigger}
                type="button"
                aria-label={t.nav.menu}
                aria-expanded={open}
                aria-haspopup="dialog"
                onClick={openMenu}
                className="magnetic relative grid size-11 place-items-center rounded-xl border border-white/15 bg-white/5 backdrop-blur-md transition-colors hover:bg-white/10"
            >
                <span aria-hidden="true" className="flex w-5 flex-col gap-[5px]">
                    <span className="h-[1.5px] w-full bg-paper" />
                    <span className="h-[1.5px] w-full bg-paper" />
                    <span className="h-[1.5px] w-3/5 self-end bg-paper" />
                </span>
            </button>

            {createPortal(
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={t.nav.menu}
                    aria-hidden={!open}
                    style={{ backgroundImage: "var(--grain)" }}
                    className={`fixed inset-0 z-[200] flex touch-none flex-col overflow-hidden bg-page px-6 py-6 text-paper transition-[opacity,visibility] duration-300 sm:px-8 ${
                        open ? "visible opacity-100" : "invisible opacity-0"
                    }`}
                >
                    {/* ✕ stă exact unde era hamburgerul */}
                    <button
                        type="button"
                        aria-label={t.nav.close}
                        onClick={close}
                        style={{ top: spot.top, left: spot.left, width: spot.size, height: spot.size }}
                        className="absolute grid place-items-center rounded-xl border border-white/15 bg-white/5 transition-colors hover:bg-white/10"
                    >
                        <span aria-hidden="true" className="relative block size-5">
                            <span className="absolute left-0 top-1/2 h-[1.5px] w-full rotate-45 bg-paper" />
                            <span className="absolute left-0 top-1/2 h-[1.5px] w-full -rotate-45 bg-paper" />
                        </span>
                    </button>

                    <ul style={{ marginTop: spot.top + spot.size + 24 }} className="flex flex-1 flex-col gap-1">
                        {items.map((l, i) => {
                            const cls = `block py-3 font-heading text-[clamp(1.6rem,8vw,3rem)] font-extrabold leading-tight tracking-tighter transition-all duration-500 ${
                                l.to ? "text-accent" : "text-paper"
                            } ${open ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"}`;
                            const style = { transitionDelay: open ? `${120 + i * 70}ms` : "0ms" };
                            return (
                                <li key={l.href ?? l.to} className="border-b border-paper/10">
                                    {l.to ? (
                                        <Link to={l.to} onClick={close} className={cls} style={style}>
                                            {l.label}
                                        </Link>
                                    ) : (
                                        <a href={l.href} onClick={close} className={cls} style={style}>
                                            {l.label}
                                        </a>
                                    )}
                                </li>
                            );
                        })}
                    </ul>

                    <div className="flex items-center justify-between gap-4 pt-6">
                        <span className="text-xs font-medium uppercase tracking-widest text-paper/50">{t.langLabel}</span>
                        <LanguageToggle />
                    </div>
                </div>,
                document.body,
            )}
        </>
    );
}
