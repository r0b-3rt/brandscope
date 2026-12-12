import type { ReactNode } from "react";

// Chenarul din dashboard: transparent, cu contur subțire, ca în restul site-ului. `dark` = cardul evidențiat (accent), pentru cifra principală.
export default function Card({ children, dark = false, className = "" }: { children: ReactNode; dark?: boolean; className?: string }) {
    return (
        <section className={`rounded-3xl p-5 sm:p-6 ${dark ? "bg-accent text-midnight" : "border border-paper/15 text-paper"} ${className}`}>{children}</section>
    );
}

export function CardLabel({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
    return <p className={`text-sm font-medium ${dark ? "text-midnight/70" : "text-paper/60"}`}>{children}</p>;
}
