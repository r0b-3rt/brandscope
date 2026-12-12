import { useRef } from "react";
import type { ReactNode } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import LinesBackdrop from "@/shared/components/LinesBackdrop";
import { useI18n } from "@/shared/i18n/LanguageContext";

gsap.registerPlugin(useGSAP);

type Props = {
    children: ReactNode;
    /** două panouri unul lângă altul (creare cont): copiii își aduc singuri chenarul */
    wide?: boolean;
};

// Cadrul comun al paginilor de cont: liniile de fundal ca la Contact, bara de sus și un panou centrat.
// La fiecare intrare pe pagină (de oriunde), conținutul urcă de jos în fade, pe rând.
export default function AuthShell({ children, wide }: Props) {
    const root = useRef<HTMLDivElement>(null);
    const panel = useRef<HTMLDivElement>(null);

    useGSAP(
        () => {
            if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
            const items = Array.from(panel.current!.children);
            gsap.from(items, { autoAlpha: 0, y: 60, duration: 0.9, ease: "power3.out", stagger: 0.09, delay: 0.1 });
        },
        { scope: root },
    );

    return (
        <div ref={root} className="relative flex min-h-svh flex-col overflow-hidden">
            <LinesBackdrop />

            <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
                <div
                    ref={panel}
                    // fundal = culoarea paginii + aceeași granulație, ca liniile din spate să nu treacă prin panou (ca la chenarele din „Cum funcționează?”)
                    style={wide ? undefined : { backgroundImage: "var(--grain)" }}
                    className={wide ? "w-full max-w-5xl" : "flex w-full max-w-lg flex-col gap-6 rounded-3xl border border-paper/15 bg-page p-6 sm:p-10"}
                >
                    {children}
                </div>
            </main>
        </div>
    );
}

// Butonul principal al formularelor
export function SubmitButton({ loading, children }: { loading?: boolean; children: ReactNode }) {
    const { t } = useI18n();
    return (
        <button
            type="submit"
            disabled={loading}
            className="inline-flex h-14 w-full items-center justify-center rounded-xl bg-accent px-8 text-base font-semibold text-midnight transition-opacity hover:opacity-90 disabled:opacity-60"
        >
            {loading ? t.auth.sending : children}
        </button>
    );
}

export const linkClass = "font-medium text-paper underline underline-offset-4 transition-colors hover:text-accent";
