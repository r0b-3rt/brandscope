import type { OrgType } from "@/features/auth/auth";

// Secțiunile din bara din stânga (și din meniul de pe mobil), după tipul contului.
// `to` lipsă = secțiune „în curând”.
export type NavKey = "dashboard" | "campanii" | "live" | "festivaluri" | "setari" | "mesaje" | "cont";

export interface NavLabels {
    dashboard: string; campaigns: string; messages: string; account: string;
    live: string; festivals: string; festivalSettings: string; admin: string;
}

export function navSections(type: OrgType, t: NavLabels): { key: NavKey; label: string; to?: string; end?: boolean }[] {
    switch (type) {
        case "ADMIN":
            return [
                { key: "dashboard", label: t.admin, to: "/", end: true },
                { key: "live", label: t.live, to: "/cont/live" },
            ];
        case "FESTIVAL":
            return [
                { key: "dashboard", label: t.dashboard, to: "/", end: true },
                { key: "campanii", label: t.campaigns, to: "/cont/campanii" },
                { key: "live", label: t.live, to: "/cont/live" },
                { key: "setari", label: t.festivalSettings, to: "/cont/festival" },
                { key: "mesaje", label: t.messages },
                { key: "cont", label: t.account },
            ];
        default:
            return [
                { key: "dashboard", label: t.dashboard, to: "/", end: true },
                { key: "campanii", label: t.campaigns, to: "/cont/campanii" },
                { key: "festivaluri", label: t.festivals, to: "/cont/festivaluri" },
                { key: "live", label: t.live, to: "/cont/live" },
                { key: "mesaje", label: t.messages },
                { key: "cont", label: t.account },
            ];
    }
}
