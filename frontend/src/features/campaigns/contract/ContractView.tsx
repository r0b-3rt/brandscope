import { useI18n } from "@/shared/i18n/LanguageContext";
import { tr, currentLang } from "@/shared/i18n/tr";
import { formatMoney, formatNumber } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import type { CampaignDetail, SponsorDeliverable } from "@/features/sponsor/sponsor";
import { AnnexTitle, Article, Clause, ContractSheet, Filled, REQUIREMENT_LABEL, Signatures } from "./ContractParts";

// Contractul completat, doar pentru citire: același text ca oferta pe care a scris-o brandul,
// cu valorile în locul spațiilor goale. Brandul vede toți creatorii; influencerul doar livrabilul lui
// și onorariul lui (bugetul total al brandului nu i se arată).

const TZ = "Europe/Bucharest";
const dateTime = (d: string) =>
    new Intl.DateTimeFormat(currentLang() === "en" ? "en-GB" : "ro-RO", { timeZone: TZ, day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(d));

// Numărul contractului: ultimele caractere din id, ușor de citat („BS-3F9A2C”)
export const contractNumber = (id: string) => `BS-${id.slice(-6).toUpperCase()}`;

function Deliverable({ d, i }: { d: SponsorDeliverable; i: number }) {
    const slots = d.slots.map((s, k) => (
        <span key={s.platform}>
            {k > 0 && (k === d.slots.length - 1 ? tr(" și ", " and ") : ", ")}
            <Filled>{s.count}</Filled> {s.count === 1 ? tr("clip", "clip") : tr("clipuri", "clips")} {tr("pe", "on")} <Filled>{PLATFORM_LABEL[s.platform]}</Filled>
        </span>
    ));
    return (
        <div className="border border-midnight/15 bg-white/60 px-5 py-4 text-[0.95rem] leading-[2.2]">
            <p className="font-sans text-xs font-semibold uppercase tracking-widest text-midnight/50">{tr("Creatorul nr.", "Creator no.")} {i + 1}</p>
            <p>
                <Filled>{d.creatorName ?? tr("Creatorul", "The Creator")}</Filled> {tr("se obligă să publice", "undertakes to publish")} {slots}, {tr("până la", "by")} <Filled>{dateTime(d.deadline)}</Filled>, {tr("pentru un onorariu de", "for a fee of")}{" "}
                <Filled>{formatMoney(d.fee)}</Filled>, {tr("cu o țintă de", "with a target of")} <Filled>{formatNumber(d.expectedViews)}</Filled> {tr("vizualizări", "views")}.
            </p>
        </div>
    );
}

export default function ContractView({ campaign, viewer }: { campaign: CampaignDetail; viewer: "BRAND" | "CREATOR" }) {
    useI18n();
    const c = campaign;
    const mine = viewer === "CREATOR" ? c.deliverables[0] : undefined;
    const accepted = mine?.status === "ACCEPTED";
    const acceptedAt = mine?.history.find(h => h.type === "ACCEPTED")?.at ?? mine?.respondedAt;
    const fees = c.deliverables.reduce((t, d) => t + d.fee, 0);

    return (
        <ContractSheet id={`contract-${c.id}`} number={c.publishedAt ? contractNumber(c.id) : undefined} date={c.publishedAt ?? c.createdAt}>
            <Article n={1} title={tr("Părțile", "The parties")}>
                <Clause n="1.1.">
                    <strong>{c.brandName ?? tr("Brandul", "The Brand")}</strong>, {tr("denumit în continuare", "hereinafter")} <em>{tr("„Brandul”", "“the Brand”")}</em>, {tr("și", "and")}{" "}
                    {mine ? (
                        <>
                            <strong>{mine.creatorName}</strong>, {tr("denumit în continuare", "hereinafter")} <em>{tr("„Creatorul”", "“the Creator”")}</em>,
                        </>
                    ) : (
                        <>
                            {tr("creatorii de conținut enumerați în", "the content creators listed in")} <strong>{tr("Anexa 1", "Annex 1")}</strong>, {tr("denumiți fiecare", "each hereinafter")} <em>{tr("„Creatorul”", "“the Creator”")}</em>,
                        </>
                    )}{" "}
                    {tr("au convenit asupra prezentului contract.", "have agreed on this agreement.")}
                </Clause>
            </Article>

            <Article n={2} title={tr("Obiectul contractului", "Subject of the agreement")}>
                <Clause n="2.1.">
                    {tr("Creatorul realizează și publică conținut pentru campania", "The Creator produces and publishes content for the campaign")} <Filled>{c.title}</Filled>, {tr("care promovează produsul", "which promotes the product")} <Filled>{c.product}</Filled>
                    {c.festivalName ? (
                        <>
                            {" "}{tr("în cadrul festivalului", "at the festival")} <Filled>{c.festivalName}</Filled>
                        </>
                    ) : null}
                    .
                </Clause>
                {c.description && (
                    <div>
                        <Clause n="2.2.">{tr("Indicații ale Brandului pentru Creator:", "The Brand's guidance for the Creator:")}</Clause>
                        <blockquote className="mt-1 border-l-2 border-midnight/20 bg-midnight/[0.03] px-4 py-2 italic leading-7">{c.description}</blockquote>
                    </div>
                )}
            </Article>

            <Article n={3} title={tr("Durata", "Duration")}>
                <Clause n="3.1.">
                    {tr("Campania se desfășoară de la", "The campaign runs from")} <Filled>{c.startsAt ? dateTime(c.startsAt) : tr("publicare", "publication")}</Filled> {tr("până la", "until")}{" "}
                    <Filled>{c.endsAt ? dateTime(c.endsAt) : tr("ultimul termen din Anexa 1", "the last deadline in Annex 1")}</Filled>.
                </Clause>
            </Article>

            <Article n={4} title={tr("Conținutul clipurilor", "Content of the clips")}>
                <Clause n="4.1.">
                    {tr("Fiecare clip publicat de Creator va respecta următoarele cerințe, verificate automat de BrandScope, cu secunda și imaginea în care apar:", "Each clip published by the Creator will meet the following requirements, checked automatically by BrandScope, with the second and frame where they appear:")}
                </Clause>
                {c.requirements.length === 0 ? (
                    <p className="pl-2 italic text-midnight/50">{tr("Brandul nu a stabilit cerințe speciale.", "The Brand has not set any special requirements.")}</p>
                ) : (
                    <ol className="flex flex-col gap-1 pl-2">
                        {c.requirements.map((r, i) => (
                            <li key={r.id}>
                                <span className="text-midnight/50">{String.fromCharCode(97 + i)})</span> <Filled>{r.text}</Filled>{" "}
                                <span className="text-midnight/50">— {REQUIREMENT_LABEL[r.type] ?? r.type}</span>
                            </li>
                        ))}
                    </ol>
                )}
            </Article>

            <Article n={5} title={tr("Promovarea", "Promotion")}>
                <Clause n="5.1.">
                    {c.discountCode ? (
                        <>
                            {tr("Creatorul menționează codul de reducere", "The Creator mentions the discount code")} <Filled>{c.discountCode}</Filled>
                        </>
                    ) : (
                        <>{tr("Campania nu are cod de reducere", "The campaign has no discount code")}</>
                    )}
                    {c.targetUrl ? (
                        <>
                            {" "}{tr("și trimite publicul către", "and sends the audience to")} <Filled>{c.targetUrl}</Filled>, {tr("prin linkul scurt personal", "through the personal short link")}
                            {mine?.trackingLink ? (
                                <>
                                    {" "}<Filled>{mine.trackingLink.path}</Filled>
                                </>
                            ) : (
                                tr(" pe care îl primește la acceptare", " that they receive on acceptance")
                            )}
                        </>
                    ) : null}
                    .
                </Clause>
            </Article>

            <Article n={6} title={tr("Valoarea contractului", "Value of the agreement")}>
                {viewer === "BRAND" && c.budget != null ? (
                    <>
                        <Clause n="6.1.">
                            {tr("Bugetul total al campaniei este de", "The total campaign budget is")} <Filled>{formatMoney(c.budget)}</Filled>, {tr("din care onorariile creatorilor din Anexa 1 însumează", "of which the creators' fees in Annex 1 add up to")}{" "}
                            <Filled>{formatMoney(fees)}</Filled>.
                        </Clause>
                        {c.cpm != null && (
                            <Clause n="6.2.">
                                {tr("Pentru comparația din rapoarte, costul reclamelor plătite se consideră", "For the comparison in the reports, the cost of paid ads is taken as")} <Filled>{formatMoney(c.cpm)}</Filled> {tr("la 1.000 de afișări.", "per 1,000 impressions.")}
                            </Clause>
                        )}
                    </>
                ) : (
                    <Clause n="6.1.">
                        {tr("Pentru livrabilele din Anexa 1, Creatorul primește un onorariu de", "For the deliverables in Annex 1, the Creator receives a fee of")} <Filled>{formatMoney(mine?.fee ?? 0)}</Filled>, {tr("după publicarea tuturor clipurilor.", "after all the clips are published.")}
                    </Clause>
                )}
            </Article>

            <Article n={7} title={tr("Acceptarea și rapoartele", "Acceptance and reports")}>
                <Clause n="7.1.">
                    {tr("Oferta devine contract în momentul în care Creatorul o acceptă din contul său BrandScope. Creatorul are la dispoziție 72 de ore pentru răspuns, dar nu mai mult decât termenul din Anexa 1", "The offer becomes an agreement when the Creator accepts it from their BrandScope account. The Creator has 72 hours to reply, but no longer than the deadline in Annex 1")}
                    {mine?.expiresAt && mine.status === "INVITED" ? (
                        <>
                            {" "}— {tr("adică până la", "that is, until")} <Filled>{dateTime(mine.expiresAt)}</Filled>
                        </>
                    ) : null}
                    .
                </Clause>
                <Clause n="7.2.">
                    {tr("După acceptare, termenii nu se mai modifică. Rezultatele fiecărei postări se raportează automat la 24 de ore și la 7 zile de la publicare.", "After acceptance, the terms can no longer be changed. The results of each post are reported automatically at 24 hours and at 7 days after publication.")}
                </Clause>
            </Article>

            <section className="flex flex-col gap-4 border-t border-midnight/20 pt-8">
                <AnnexTitle />
                {c.deliverables.map((d, i) => (
                    <Deliverable key={d.creatorId} d={d} i={i} />
                ))}
            </section>

            <Signatures
                brand={{
                    name: c.brandName ?? tr("Brandul", "The Brand"),
                    note: c.publishedAt ? tr(`semnat electronic la ${dateTime(c.publishedAt)}`, `signed electronically on ${dateTime(c.publishedAt)}`) : tr("ciornă, încă netrimisă", "draft, not sent yet"),
                    signed: !!c.publishedAt,
                }}
                creator={
                    mine
                        ? {
                              name: accepted ? (mine.creatorName ?? tr("Creatorul", "The Creator")) : mine.status === "DECLINED" ? tr("refuzat", "declined") : tr("în așteptare", "pending"),
                              note: accepted && acceptedAt ? tr(`semnat prin acceptare la ${dateTime(acceptedAt)}`, `signed by acceptance on ${dateTime(acceptedAt)}`) : tr("semnează prin acceptare, din contul BrandScope", "signs by acceptance, from their BrandScope account"),
                              signed: accepted,
                          }
                        : {
                              name: tr(`${c.deliverables.filter(d => d.status === "ACCEPTED").length} din ${c.deliverables.length} au semnat`, `${c.deliverables.filter(d => d.status === "ACCEPTED").length} of ${c.deliverables.length} signed`),
                              note: tr("fiecare creator semnează prin acceptare", "each creator signs by acceptance"),
                              signed: c.deliverables.some(d => d.status === "ACCEPTED"),
                          }
                }
            />
        </ContractSheet>
    );
}
