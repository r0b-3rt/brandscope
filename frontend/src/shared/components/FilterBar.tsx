export type FilterItem<K> = { key: K; label: string; count: number; highlight?: boolean };

// Chenarul lung din partea de sus a paginii „Campanii”: toate filtrele într-un singur rând, ca niște tab-uri.
// Tab-ul ales are același aspect ca tab-ul activ din bara verticală (fundal ușor și contur).
export default function FilterBar<K extends string | null>({ items, active, onChange, hideCount }: { items: FilterItem<K>[]; active: K; onChange: (k: K) => void; hideCount?: boolean }) {
    return (
        <div role="tablist" data-lenis-prevent className="flex gap-1.5 overflow-x-auto rounded-3xl border border-paper/15 p-2 [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: "none" }}>
            {items.map(f => {
                const on = f.key === active;
                return (
                    <button
                        key={String(f.key)}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        onClick={() => onChange(f.key)}
                        className={`flex h-12 min-w-fit flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border px-5 text-sm font-medium transition-colors ${
                            on ? "border-paper/25 bg-paper/10 text-paper" : "border-transparent text-paper/60 hover:bg-paper/5 hover:text-paper"
                        }`}
                    >
                        {f.label}
                        {!hideCount && <span className={f.highlight && !on ? "rounded-full bg-accent px-1.5 text-xs font-semibold text-midnight" : "text-xs opacity-60"}>{f.count}</span>}
                    </button>
                );
            })}
        </div>
    );
}
