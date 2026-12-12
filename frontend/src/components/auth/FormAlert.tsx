import type { ReactNode } from "react";

// Mesaj la nivel de formular (eroare de la server, confirmare)
export default function FormAlert({ children, tone = "error" }: { children: ReactNode; tone?: "error" | "info" }) {
    return (
        <p
            role={tone === "error" ? "alert" : "status"}
            className={`rounded-xl border px-4 py-3 text-sm ${
                tone === "error" ? "border-red-400/40 text-red-300" : "border-paper/20 text-paper/70"
            }`}
        >
            {children}
        </p>
    );
}
