import { useI18n } from "@/shared/i18n/LanguageContext";
// Scheletul dashboard-ului: aceleași chenare, în aceleași locuri, dar goale și pulsând. Apare cât se încarcă datele.
const block = "animate-pulse rounded-3xl border border-paper/10 bg-paper/[0.04]";
const bar = "rounded-full bg-paper/10";

function StatSkeleton() {
    return (
        <div className={`${block} flex h-36 flex-col justify-between p-5 sm:p-6`}>
            <div className={`${bar} h-3 w-28`} />
            <div className="flex flex-col gap-2">
                <div className={`${bar} h-8 w-36`} />
                <div className={`${bar} h-2.5 w-44`} />
            </div>
        </div>
    );
}

// Conținutul principal (fără bara laterală și antet)
export function MainSkeleton() {
    const { t } = useI18n();
    return (
        <div aria-busy="true" aria-label={t.dash.loading} className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map(i => (
                    <StatSkeleton key={i} />
                ))}
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
                <div className={`${block} flex min-h-72 flex-col gap-4 p-5 sm:p-6`}>
                    <div className={`${bar} h-3 w-36`} />
                    <div className="flex flex-1 items-end gap-3 pt-6">
                        {[40, 65, 50, 80, 60, 90, 70].map((h, i) => (
                            <div key={i} className="flex-1 rounded-t-xl bg-paper/10" style={{ height: `${h}%` }} />
                        ))}
                    </div>
                </div>

                <div className={`${block} flex flex-col gap-4 p-5 sm:p-6`}>
                    <div className={`${bar} mx-auto h-3 w-32`} />
                    <div className="grid grid-cols-7 gap-2">
                        {Array.from({ length: 35 }).map((_, i) => (
                            <div key={i} className="mx-auto size-8 rounded-full bg-paper/[0.07]" />
                        ))}
                    </div>
                    <div className={`${bar} h-12 w-full rounded-2xl`} />
                </div>
            </div>

            <div className={`${block} flex flex-col gap-4 p-5 sm:p-6`}>
                <div className="flex items-center justify-between">
                    <div className={`${bar} h-3 w-40`} />
                    <div className={`${bar} h-10 w-40`} />
                </div>
                {[0, 1, 2, 3].map(i => (
                    <div key={i} className="flex items-center justify-between gap-4 border-t border-paper/10 pt-4">
                        <div className={`${bar} h-3 w-1/3`} />
                        <div className={`${bar} hidden h-3 w-24 sm:block`} />
                        <div className={`${bar} h-6 w-20`} />
                    </div>
                ))}
            </div>
        </div>
    );
}

// Tot ecranul: și bara laterală, și antetul sunt schelet (când încă nu știm cine ești)
export default function FullDashboardSkeleton() {
    return (
        <div className="min-h-svh font-sans text-paper">
            <div className="mx-auto grid max-w-[96rem] gap-6 p-3 sm:p-5 lg:grid-cols-[4.5rem_1fr]">
                <aside className="hidden lg:flex lg:h-[calc(100svh-2.5rem)] lg:flex-col lg:items-center lg:justify-between lg:rounded-3xl lg:border lg:border-paper/10 lg:py-4">
                    <div className="size-11 animate-pulse rounded-full bg-paper/10" />
                    <div className="flex flex-col gap-2">
                        {[0, 1, 2, 3].map(i => (
                            <div key={i} className="size-11 animate-pulse rounded-2xl bg-paper/[0.07]" />
                        ))}
                    </div>
                    <div className="size-11 animate-pulse rounded-2xl bg-paper/[0.07]" />
                </aside>
                <main className="flex min-w-0 flex-col gap-5">
                    <div className="flex items-center justify-between">
                        <div className="flex flex-col gap-2">
                            <div className={`${bar} h-8 w-48 animate-pulse`} />
                            <div className={`${bar} h-3 w-40 animate-pulse`} />
                        </div>
                        <div className={`${bar} h-11 w-44 animate-pulse`} />
                    </div>
                    <MainSkeleton />
                </main>
            </div>
        </div>
    );
}
