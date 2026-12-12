import { useMemo, useState } from "react";
import type { Campaign } from "../../lib/influencer";
import { campaignProgress } from "../../lib/influencer";
import { dayKey, daysUntil, formatDay } from "../../lib/format";
import Card from "./Card";

const WEEKDAYS = ["L", "Ma", "Mi", "J", "V", "S", "D"];
const MONTH = new Intl.DateTimeFormat("ro-RO", { month: "long", year: "numeric" });

type Due = { id: string; title: string; brand: string; key: string; date: string; open: boolean; remaining: number };

// Calendarul termenelor: zilele în care se termină o campanie. Verde = mai ai clipuri de livrat, gri = deja predat.
export default function DeadlineCalendar({ campaigns }: { campaigns: Campaign[] }) {
    const today = new Date();
    const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
    const [selected, setSelected] = useState<string | null>(null);
    const todayKey = dayKey(today);

    const dues = useMemo<Due[]>(
        () =>
            campaigns.flatMap(c => {
                const p = campaignProgress(c);
                if (!p.deadline) return [];
                return [{ id: c.id, title: c.title, brand: c.brandName, key: dayKey(p.deadline), date: p.deadline, open: c.status === "ACTIVE" && p.remaining > 0, remaining: p.remaining }];
            }),
        [campaigns],
    );
    const byDay = useMemo(() => {
        const m = new Map<string, Due[]>();
        for (const d of dues) m.set(d.key, [...(m.get(d.key) ?? []), d]);
        return m;
    }, [dues]);

    // celulele lunii: începe lunea, cu goluri înainte de ziua 1
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = Array.from({ length: offset + daysInMonth }, (_, i) => (i < offset ? null : i - offset + 1));
    const keyOf = (day: number) => `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

    // lista de sub calendar: ziua aleasă, altfel termenele următoare
    const upcoming = dues.filter(d => d.open && d.key >= todayKey).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
    const list = selected ? (byDay.get(selected) ?? []) : upcoming;

    return (
        <Card className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
                <button type="button" aria-label="Luna anterioară" onClick={() => setCursor(new Date(year, month - 1, 1))} className="grid size-9 place-items-center rounded-full text-lg transition-colors hover:bg-paper/10">
                    ‹
                </button>
                <p className="text-base font-semibold capitalize">{MONTH.format(cursor)}</p>
                <button type="button" aria-label="Luna următoare" onClick={() => setCursor(new Date(year, month + 1, 1))} className="grid size-9 place-items-center rounded-full text-lg transition-colors hover:bg-paper/10">
                    ›
                </button>
            </div>

            <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
                {WEEKDAYS.map(w => (
                    <span key={w} className="py-1 font-medium text-paper/40">
                        {w}
                    </span>
                ))}
                {cells.map((day, i) => {
                    if (day == null) return <span key={`e${i}`} />;
                    const key = keyOf(day);
                    const items = byDay.get(key);
                    const open = items?.some(d => d.open);
                    const isToday = key === todayKey;
                    const isSel = key === selected;
                    return (
                        <button
                            key={key}
                            type="button"
                            disabled={!items}
                            onClick={() => setSelected(isSel ? null : key)}
                            aria-label={items ? `${day}: ${items.map(d => d.title).join(", ")}` : String(day)}
                            className={`mx-auto grid size-9 place-items-center rounded-full text-sm transition-colors ${
                                isSel
                                    ? "bg-paper text-midnight"
                                    : open
                                      ? "bg-accent font-semibold text-midnight"
                                      : items
                                        ? "bg-paper/10 font-medium text-paper/60"
                                        : isToday
                                          ? "font-semibold ring-1 ring-paper/50"
                                          : "text-paper/70"
                            } ${items ? "cursor-pointer hover:ring-2 hover:ring-paper/40" : "cursor-default"}`}
                        >
                            {day}
                        </button>
                    );
                })}
            </div>

            <div className="flex flex-col gap-2 border-t border-paper/10 pt-4">
                <p className="text-xs font-medium uppercase tracking-widest text-paper/50">
                    {selected ? `Termene pe ${formatDay(selected + "T12:00:00Z")}` : "Termene apropiate"}
                </p>
                {list.length === 0 ? (
                    <p className="text-sm text-paper/50">{selected ? "Niciun termen în ziua asta." : "Nu ai termene în așteptare."}</p>
                ) : (
                    <ul className="flex flex-col gap-2">
                        {list.map(d => {
                            const left = daysUntil(d.date);
                            return (
                                <li key={d.id} className="flex items-center justify-between gap-3 rounded-2xl bg-paper/5 px-3 py-2">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold">{d.title}</p>
                                        <p className="truncate text-xs text-paper/50">{d.brand}</p>
                                    </div>
                                    <p className={`shrink-0 text-xs font-medium ${d.open ? "text-paper" : "text-paper/40"}`}>
                                        {!d.open ? "Predat" : left < 0 ? "Depășit" : left === 0 ? "Azi" : `În ${left} ${left === 1 ? "zi" : "zile"}`}
                                    </p>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </Card>
    );
}
