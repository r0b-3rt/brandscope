import { FRAME_H, FRAME_MIN } from "./frame";
import { useI18n } from "@/shared/i18n/LanguageContext";
// Scheletul dashboard-ului: aceleași chenare, în aceleași locuri, dar goale și pulsând. Apare cât se încarcă datele.
const block = "animate-pulse rounded-3xl border border-paper/10 bg-paper/[0.04]";
const bar = "rounded-full bg-paper/10";

// Toate înălțimile de aici sunt măsurate pe dashboard-ul real (cifre: 154px; grafic: 330px; calendar: ~403px; tabel: ~362px),
// ca la apariția datelor să nu sară nimic.
function StatSkeleton() {
    return (
        <div className={`${block} flex h-[154px] flex-col justify-between p-5 sm:p-6`}>
            <div className="flex h-5 items-center">
                <div className={`${bar} h-3 w-28`} />
            </div>
            <div className="flex flex-col gap-1">
                <div className={`${bar} h-10 w-36`} />
                <div className="flex h-4 items-center">
                    <div className={`${bar} h-2.5 w-44`} />
                </div>
            </div>
        </div>
    );
}

// Conținutul principal (fără bara laterală)
export function MainSkeleton() {
    const { t } = useI18n();
    return (
        <div aria-busy="true" aria-label={t.dash.loading} className="flex flex-1 flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map(i => (
                    <StatSkeleton key={i} />
                ))}
            </div>

            <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
                {/* graficul: antet de 40px și zona de 224px */}
                <div className={`${block} flex flex-col gap-4 p-5 sm:p-6`}>
                    <div className="flex h-10 flex-col justify-between py-1">
                        <div className={`${bar} h-3.5 w-36`} />
                        <div className={`${bar} h-2.5 w-52`} />
                    </div>
                    <div className="flex h-56 items-end gap-3">
                        {[40, 65, 50, 80, 60, 90, 70].map((h, i) => (
                            <div key={i} className="flex-1 rounded-t-xl bg-paper/10" style={{ height: `${h}%` }} />
                        ))}
                    </div>
                </div>

                {/* calendarul: luna cu săgeți (36px), grila de 224px, apoi termenele */}
                <div className={`${block} flex flex-col gap-4 p-5 sm:p-6`}>
                    <div className="flex h-9 items-center justify-between">
                        <div className="size-9 rounded-full bg-paper/10" />
                        <div className={`${bar} h-3.5 w-32`} />
                        <div className="size-9 rounded-full bg-paper/10" />
                    </div>
                    <div className="grid grid-cols-7 gap-y-1">
                        {Array.from({ length: 7 }).map((_, i) => (
                            <div key={i} className="flex h-6 items-center justify-center">
                                <div className={`${bar} h-2 w-3 bg-paper/[0.07]`} />
                            </div>
                        ))}
                        {Array.from({ length: 35 }).map((_, i) => (
                            <div key={i} className="mx-auto size-9 rounded-full bg-paper/[0.07]" />
                        ))}
                    </div>
                    <div className="flex flex-col gap-2 border-t border-paper/10 pt-4">
                        <div className="flex h-4 items-center">
                            <div className={`${bar} h-2.5 w-36`} />
                        </div>
                        <div className="flex h-5 items-center">
                            <div className={`${bar} h-3 w-48`} />
                        </div>
                    </div>
                </div>
            </div>

            {/* tabelul de campanii: antet de 40px, apoi antetul coloanelor (32px) și rânduri de 45px */}
            <div className={`${block} flex flex-1 flex-col gap-4 p-5 sm:p-6`}>
                <div className="flex h-10 items-center justify-between gap-4">
                    <div className="flex flex-col gap-2">
                        <div className={`${bar} h-3.5 w-40`} />
                        <div className={`${bar} h-2.5 w-20`} />
                    </div>
                    <div className={`${bar} h-10 w-40`} />
                </div>
                <div className="h-[256px] overflow-hidden">
                    <div className="flex h-8 items-center justify-between gap-4">
                        {[28, 16, 20, 14, 12].map((w, i) => (
                            <div key={i} className={`${bar} h-2.5 bg-paper/[0.07]`} style={{ width: `${w}%` }} />
                        ))}
                    </div>
                    {[0, 1, 2, 3, 4].map(i => (
                        <div key={i} className="flex h-[45px] items-center justify-between gap-4 border-t border-paper/10">
                            <div className={`${bar} h-3 w-1/4`} />
                            <div className={`${bar} hidden h-3 w-24 sm:block`} />
                            <div className={`${bar} hidden h-3 w-28 sm:block`} />
                            <div className={`${bar} h-3 w-20`} />
                            <div className={`${bar} h-6 w-20`} />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}

// Tot ecranul, ca pagina de acum: bara verticală (profil și tab-uri sus, data în centru, limba și ieșirea jos) și conținutul.
// Aceeași structură și aceleași dimensiuni ca SponsorShell. `variant="campaigns"`: chenarul cu filtre și lista de campanii (în cadrul cu înălțimea dashboard-ului).
export default function FullDashboardSkeleton({ withHeader, variant = "dashboard" }: { withHeader?: boolean; variant?: "dashboard" | "campaigns" }) {
    const { t } = useI18n();
    const tab = "size-11 animate-pulse rounded-2xl bg-paper/[0.07]";
    const campaigns = variant === "campaigns";
    return (
        <div aria-busy="true" aria-label={t.dash.loading} className="flex min-h-svh items-center justify-center font-sans text-paper">
            <div className="w-full max-w-[96rem] p-3 sm:p-5">
                <div className={`grid gap-6 lg:grid-cols-[4.5rem_1fr] ${campaigns ? `h-[calc(100svh-1.5rem)] grid-rows-[minmax(0,1fr)] ${FRAME_H}` : FRAME_MIN}`}>
                    <aside className="relative hidden lg:flex lg:flex-col lg:items-center lg:gap-6 lg:rounded-3xl lg:border lg:border-paper/15 lg:pb-[28px] lg:pt-[39px]">
                        <div className="size-11 animate-pulse rounded-full bg-paper/10" />
                        <div className="flex flex-col gap-2">
                            {[0, 1, 2, 3].map(i => (
                                <div key={i} className={tab} />
                            ))}
                        </div>
                        {/* data, în centrul barei */}
                        <div className="pointer-events-none absolute inset-x-0 top-1/2 flex h-[62px] -translate-y-1/2 flex-col items-center justify-between py-1">
                            <div className={`${bar} h-6 w-7 animate-pulse`} />
                            <div className={`${bar} h-2 w-8 animate-pulse`} />
                            <div className={`${bar} h-2 w-6 animate-pulse bg-paper/[0.07]`} />
                        </div>
                        {/* jos: limba și ieșirea */}
                        <div className="mt-auto flex flex-col items-center gap-6">
                            <div className="h-[4.75rem] w-11 animate-pulse rounded-xl border border-paper/10 bg-paper/[0.05]" />
                            <div className={tab} />
                        </div>
                    </aside>
                    <main className={`flex min-w-0 flex-col gap-5 ${campaigns ? "min-h-0" : ""}`}>
                        {withHeader && (
                            <div className="flex items-center justify-between">
                                <div className="flex flex-col gap-2">
                                    <div className={`${bar} h-8 w-48 animate-pulse`} />
                                    <div className={`${bar} h-3 w-40 animate-pulse`} />
                                </div>
                                <div className={`${bar} h-11 w-44 animate-pulse`} />
                            </div>
                        )}
                        {campaigns ? (
                            <>
                                {/* chenarul lung cu filtre (66px) */}
                                <div className="flex gap-1.5 rounded-3xl border border-paper/15 p-2">
                                    {[0, 1, 2, 3, 4].map(i => (
                                        <div key={i} className="h-12 flex-1 animate-pulse rounded-2xl bg-paper/[0.05]" />
                                    ))}
                                </div>
                                {/* lista: carduri de 361px, tăiate la marginea cadrului */}
                                <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
                                    {[0, 1, 2, 3, 4].map(i => (
                                        <div key={i} className={`${block} h-[361px] shrink-0`} />
                                    ))}
                                </div>
                            </>
                        ) : (
                            <MainSkeleton />
                        )}
                    </main>
                </div>
            </div>
        </div>
    );
}
