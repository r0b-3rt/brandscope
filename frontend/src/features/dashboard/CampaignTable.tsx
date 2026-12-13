import type { Campaign } from "@/features/influencer/influencer";
import { campaignProgress } from "@/features/influencer/influencer";
import { formatDayLong, formatMoney } from "@/shared/lib/format";
import { useI18n } from "@/shared/i18n/LanguageContext";
import Card from "@/shared/components/Card";

function Status({ c }: { c: Campaign }) {
    const { t } = useI18n();
    const p = campaignProgress(c);
    if (c.status === "COMPLETED") return <span className="rounded-full bg-paper/10 px-3 py-1 text-xs font-medium text-paper/70">{t.table.completed}</span>;
    if (p.planned > 0 && p.remaining === 0) return <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-midnight">{t.table.posted}</span>;
    return <span className="rounded-full border border-paper/30 px-3 py-1 text-xs font-medium text-paper">{t.table.toDeliver(p.remaining)}</span>;
}

export default function CampaignTable({ campaigns, onAdd, className = "" }: { campaigns: Campaign[]; onAdd: () => void; className?: string }) {
    const { t } = useI18n();
    const rows = [...campaigns].sort((a, b) => (campaignProgress(a).deadline ?? "").localeCompare(campaignProgress(b).deadline ?? ""));

    return (
        <Card className={`flex min-h-[362px] flex-col gap-4 ${className}`}>
            <div className="flex items-center justify-between gap-4">
                <div>
                    <h2 className="text-base font-semibold">{t.table.title}</h2>
                    <p className="text-xs text-paper/50">{t.table.total(campaigns.length)}</p>
                </div>
                <button
                    type="button"
                    onClick={onAdd}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-midnight transition-opacity hover:opacity-90"
                >
                    <span aria-hidden="true" className="text-lg leading-none">+</span> {t.table.add}
                </button>
            </div>

            {rows.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-paper/15 p-6 text-center text-sm text-paper/50">
                    {t.table.empty}
                </p>
            ) : (
                // tabelul derulează în chenar când sunt multe campanii: chenarul și dashboard-ul nu cresc
                <div data-lenis-prevent className="-mx-2 min-h-0 flex-1 overflow-auto px-2 [contain:size] [&::-webkit-scrollbar]:hidden" style={{ scrollbarWidth: "none" }}>
                    <table className="w-full min-w-[34rem] text-left text-sm">
                        <thead className="sticky top-0 z-10 bg-page">
                            <tr className="text-xs text-paper/50">
                                <th className="py-2 pr-4 font-medium">{t.table.campaign}</th>
                                <th className="py-2 pr-4 font-medium">{t.table.brand}</th>
                                <th className="py-2 pr-4 font-medium">{t.table.deadline}</th>
                                <th className="py-2 pr-4 text-right font-medium">{t.table.fee}</th>
                                <th className="py-2 text-right font-medium">{t.table.status}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-paper/10">
                            {rows.map(c => {
                                const p = campaignProgress(c);
                                return (
                                    <tr key={c.id}>
                                        <td className="max-w-56 truncate py-3 pr-4 font-semibold">{c.title}</td>
                                        <td className="py-3 pr-4 text-paper/70">{c.brandName}</td>
                                        <td className="whitespace-nowrap py-3 pr-4 text-paper/70">{p.deadline ? formatDayLong(p.deadline) : "–"}</td>
                                        <td className="whitespace-nowrap py-3 pr-4 text-right tabular-nums">{formatMoney(p.fee)}</td>
                                        <td className="py-3 text-right">
                                            <Status c={c} />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </Card>
    );
}
