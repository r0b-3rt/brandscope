import { useCallback, useEffect, useMemo, useState } from "react";
import Card from "@/shared/components/Card";
import FilterBar from "@/shared/components/FilterBar";
import FullDashboardSkeleton from "@/shared/layout/DashboardSkeleton";
import SponsorShell from "@/shared/layout/SponsorShell";
import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr } from "@/shared/i18n/tr";
import { errorMessage } from "@/shared/lib/api";
import { formatDayLong, formatNumber } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import { getFestivalBrands, getFestivalPosts } from "@/features/festival/festival";
import type { FestivalBrand, FestivalPost } from "@/features/festival/festival";

const MIN_SKELETON_MS = 700;

type Campaign = { key: string; brand: string; title: string; stand: string | null; posts: FestivalPost[] };

// Tab-ul „Campanii” al festivalului: toate campaniile brandurilor din festival, cu influencerii, platformele și rezultatele lor.
// Chenarul de sus filtrează pe brand. Datele vin din postările din festival; campaniile fără nicio postare apar doar ca număr.
export default function FestivalCampaignsPage() {
    useI18n();
    const [data, setData] = useState<{ brands: FestivalBrand[]; posts: FestivalPost[] } | null>(null);
    const [error, setError] = useState("");
    const [brand, setBrand] = useState<string | null>(null);

    const load = useCallback(async () => {
        setError("");
        try {
            const [brands, posts] = await Promise.all([getFestivalBrands(), getFestivalPosts(), new Promise(r => setTimeout(r, MIN_SKELETON_MS))]);
            setData({ brands, posts });
        } catch (e) {
            setError(errorMessage(e));
        }
    }, []);
    useEffect(() => {
        void load();
    }, [load]);

    const campaigns = useMemo<Campaign[]>(() => {
        const m = new Map<string, Campaign>();
        for (const p of data?.posts ?? []) {
            const key = `${p.brandName}||${p.campaignTitle}`;
            const c = m.get(key) ?? { key, brand: p.brandName, title: p.campaignTitle, stand: p.stand?.name ?? null, posts: [] };
            c.posts.push(p);
            m.set(key, c);
        }
        return [...m.values()].sort((a, b) => a.brand.localeCompare(b.brand));
    }, [data]);

    if (!data && !error) return <FullDashboardSkeleton variant="campaigns" />;

    const brandNames = (data?.brands ?? []).map(b => b.brandName).sort((a, b) => a.localeCompare(b));
    const countOf = (name: string | null) => campaigns.filter(c => !name || c.brand === name).length;
    const visible = campaigns.filter(c => !brand || c.brand === brand);
    // campaniile care încă nu au nicio postare (numărul total vine de la server)
    const withoutPosts = (data?.brands ?? [])
        .filter(b => !brand || b.brandName === brand)
        .map(b => ({ name: b.brandName, n: b.campaigns - campaigns.filter(c => c.brand === b.brandName).length }))
        .filter(x => x.n > 0);

    return (
        <SponsorShell
            hideHeader
            fit
            title={tr("Campanii", "Campaigns")}
            subtitle={tr("Campaniile brandurilor din festival.", "The brands' campaigns at the festival.")}
            roleLabel={tr("Festival", "Festival")}
            toolbar={
                <FilterBar
                    items={[
                        { key: null as string | null, label: tr("Toate", "All"), count: campaigns.length },
                        ...brandNames.map(n => ({ key: n as string | null, label: n, count: countOf(n) })),
                    ]}
                    active={brand}
                    onChange={setBrand}
                />
            }
        >
            {error && (
                <Card className="flex items-center justify-between gap-4">
                    <p role="alert" className="text-sm text-red-300">
                        {error}
                    </p>
                    <button type="button" onClick={() => void load()} className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-midnight">
                        {tr("Încearcă din nou", "Try again")}
                    </button>
                </Card>
            )}

            {data && (
                <div className="flex flex-col gap-4">
                    {visible.length === 0 && withoutPosts.length === 0 && (
                        <p className="rounded-3xl border border-dashed border-paper/15 p-8 text-center text-sm text-paper/50">{tr("Nicio campanie încă.", "No campaigns yet.")}</p>
                    )}

                    {visible.map(c => {
                        const views = c.posts.reduce((t, p) => t + (p.views ?? 0), 0);
                        const effects = c.posts.map(p => p.trafficEffect?.change).filter((v): v is number => v != null);
                        const effect = effects.length ? effects.reduce((a, b) => a + b, 0) / effects.length : null;
                        const last = c.posts.map(p => p.postedAt).sort().at(-1);
                        return (
                            <Card key={c.key} className="flex flex-col gap-5">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="text-xs font-medium uppercase tracking-widest text-paper/50">{c.brand}</p>
                                        <h3 className="mt-1 text-lg font-bold">{c.title}</h3>
                                        {c.stand && <p className="mt-1 text-sm text-paper/60">{tr("Stand", "Booth")}: {c.stand}</p>}
                                    </div>
                                    <div className="text-right">
                                        <p className="font-heading text-2xl font-extrabold tracking-tight">{formatNumber(views)}</p>
                                        <p className="text-xs text-paper/50">{tr("vizualizări în total", "views in total")}</p>
                                    </div>
                                </div>

                                <div className="grid gap-3 text-sm sm:grid-cols-3">
                                    <div className="rounded-2xl bg-paper/5 px-4 py-3">
                                        <p className="text-xs text-paper/50">{tr("Influenceri", "Influencers")}</p>
                                        <p className="mt-0.5 font-medium">{new Set(c.posts.map(p => p.creatorName)).size}</p>
                                    </div>
                                    <div className="rounded-2xl bg-paper/5 px-4 py-3">
                                        <p className="text-xs text-paper/50">{tr("Postări", "Posts")}</p>
                                        <p className="mt-0.5 font-medium">{c.posts.length}</p>
                                    </div>
                                    <div className="rounded-2xl bg-paper/5 px-4 py-3">
                                        <p className="text-xs text-paper/50">{tr("Efect asupra traficului", "Effect on traffic")}</p>
                                        <p className={`mt-0.5 font-medium ${effect != null && effect < 0 ? "text-red-300" : ""}`}>
                                            {effect == null ? tr("încă nemăsurat", "not measured yet") : `${effect >= 0 ? "+" : ""}${Math.round(effect * 100)}%`}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-2">
                                    <p className="text-xs font-medium uppercase tracking-widest text-paper/50">{tr("Influenceri și de unde postează", "Influencers and where they post")}</p>
                                    <ul className="flex flex-col divide-y divide-paper/10">
                                        {[...c.posts].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).map(p => (
                                            <li key={p.submissionId} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-semibold">
                                                        {p.creatorName}
                                                        {p.creatorRating != null && <span className="ml-2 text-xs font-normal text-paper/40">{p.creatorRating.toFixed(1)}/10</span>}
                                                    </p>
                                                    <p className="truncate text-xs text-paper/50">
                                                        <a href={p.url} target="_blank" rel="noreferrer" className="underline decoration-paper/30 underline-offset-2 hover:text-paper">
                                                            {PLATFORM_LABEL[p.platform]}
                                                        </a>{" "}
                                                        · {tr("postat pe", "posted on")} {formatDayLong(p.postedAt)}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-3 text-sm tabular-nums">
                                                    <span className="text-paper/70">{p.views != null ? `${formatNumber(p.views)} ${tr("vizualizări", "views")}` : "–"}</span>
                                                    {p.trafficEffect?.change != null && (
                                                        <span className={`rounded-full px-3 py-1 text-xs font-medium ${p.trafficEffect.change >= 0 ? "bg-accent/15 text-accent" : "bg-red-500/15 text-red-300"}`}>
                                                            {p.trafficEffect.change >= 0 ? "+" : ""}
                                                            {Math.round(p.trafficEffect.change * 100)}% {tr("trafic", "traffic")}
                                                        </span>
                                                    )}
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                                {last && <p className="text-xs text-paper/40">{tr("Ultima postare", "Last post")}: {formatDayLong(last)}</p>}
                            </Card>
                        );
                    })}

                    {withoutPosts.map(x => (
                        <p key={x.name} className="rounded-3xl border border-dashed border-paper/15 p-5 text-center text-sm text-paper/50">
                            <strong className="text-paper/80">{x.name}</strong>: {tr(`încă ${x.n} ${x.n === 1 ? "campanie fără nicio postare" : "campanii fără nicio postare"}`, `${x.n} more ${x.n === 1 ? "campaign" : "campaigns"} with no post yet`)}
                        </p>
                    ))}
                </div>
            )}
        </SponsorShell>
    );
}
