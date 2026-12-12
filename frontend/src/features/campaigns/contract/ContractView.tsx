import { formatMoney, formatNumber } from "@/shared/lib/format";
import { PLATFORM_LABEL } from "@/features/influencer/influencer";
import type { CampaignDetail, SponsorDeliverable } from "@/features/sponsor/sponsor";
import { AnnexTitle, Article, Clause, ContractSheet, Filled, REQUIREMENT_LABEL, Signatures } from "./ContractParts";

// Contractul completat, doar pentru citire: același text ca oferta pe care a scris-o brandul,
// cu valorile în locul spațiilor goale. Brandul vede toți creatorii; influencerul doar livrabilul lui
// și onorariul lui (bugetul total al brandului nu i se arată).

const TZ = "Europe/Bucharest";
const dateTime = (d: string) =>
    new Intl.DateTimeFormat("ro-RO", { timeZone: TZ, day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(d));

// Numărul contractului: ultimele caractere din id, ușor de citat („BS-3F9A2C”)
export const contractNumber = (id: string) => `BS-${id.slice(-6).toUpperCase()}`;

function Deliverable({ d, i }: { d: SponsorDeliverable; i: number }) {
    const slots = d.slots.map((s, k) => (
        <span key={s.platform}>
            {k > 0 && (k === d.slots.length - 1 ? " și " : ", ")}
            <Filled>{s.count}</Filled> {s.count === 1 ? "clip" : "clipuri"} pe <Filled>{PLATFORM_LABEL[s.platform]}</Filled>
        </span>
    ));
    return (
        <div className="border border-midnight/15 bg-white/60 px-5 py-4 text-[0.95rem] leading-[2.2]">
            <p className="font-sans text-xs font-semibold uppercase tracking-widest text-midnight/50">Creatorul nr. {i + 1}</p>
            <p>
                <Filled>{d.creatorName ?? "Creatorul"}</Filled> se obligă să publice {slots}, până la <Filled>{dateTime(d.deadline)}</Filled>, pentru un onorariu de{" "}
                <Filled>{formatMoney(d.fee)}</Filled>, cu o țintă de <Filled>{formatNumber(d.expectedViews)}</Filled> vizualizări.
            </p>
        </div>
    );
}

export default function ContractView({ campaign, viewer }: { campaign: CampaignDetail; viewer: "BRAND" | "CREATOR" }) {
    const c = campaign;
    const mine = viewer === "CREATOR" ? c.deliverables[0] : undefined;
    const accepted = mine?.status === "ACCEPTED";
    const acceptedAt = mine?.history.find(h => h.type === "ACCEPTED")?.at ?? mine?.respondedAt;
    const fees = c.deliverables.reduce((t, d) => t + d.fee, 0);

    return (
        <ContractSheet id={`contract-${c.id}`} number={c.publishedAt ? contractNumber(c.id) : undefined} date={c.publishedAt ?? c.createdAt}>
            <Article n={1} title="Părțile">
                <Clause n="1.1.">
                    <strong>{c.brandName ?? "Brandul"}</strong>, denumit în continuare <em>„Brandul”</em>, și{" "}
                    {mine ? (
                        <>
                            <strong>{mine.creatorName}</strong>, denumit în continuare <em>„Creatorul”</em>,
                        </>
                    ) : (
                        <>
                            creatorii de conținut enumerați în <strong>Anexa 1</strong>, denumiți fiecare <em>„Creatorul”</em>,
                        </>
                    )}{" "}
                    au convenit asupra prezentului contract.
                </Clause>
            </Article>

            <Article n={2} title="Obiectul contractului">
                <Clause n="2.1.">
                    Creatorul realizează și publică conținut pentru campania <Filled>{c.title}</Filled>, care promovează produsul <Filled>{c.product}</Filled>
                    {c.festivalName ? (
                        <>
                            {" "}în cadrul festivalului <Filled>{c.festivalName}</Filled>
                        </>
                    ) : null}
                    .
                </Clause>
                {c.description && (
                    <div>
                        <Clause n="2.2.">Indicații ale Brandului pentru Creator:</Clause>
                        <blockquote className="mt-1 border-l-2 border-midnight/20 bg-midnight/[0.03] px-4 py-2 italic leading-7">{c.description}</blockquote>
                    </div>
                )}
            </Article>

            <Article n={3} title="Durata">
                <Clause n="3.1.">
                    Campania se desfășoară de la <Filled>{c.startsAt ? dateTime(c.startsAt) : "publicare"}</Filled> până la{" "}
                    <Filled>{c.endsAt ? dateTime(c.endsAt) : "ultimul termen din Anexa 1"}</Filled>.
                </Clause>
            </Article>

            <Article n={4} title="Conținutul clipurilor">
                <Clause n="4.1.">
                    Fiecare clip publicat de Creator va respecta următoarele cerințe, verificate automat de BrandScope, cu secunda și imaginea în care apar:
                </Clause>
                {c.requirements.length === 0 ? (
                    <p className="pl-2 italic text-midnight/50">Brandul nu a stabilit cerințe speciale.</p>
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

            <Article n={5} title="Promovarea">
                <Clause n="5.1.">
                    {c.discountCode ? (
                        <>
                            Creatorul menționează codul de reducere <Filled>{c.discountCode}</Filled>
                        </>
                    ) : (
                        <>Campania nu are cod de reducere</>
                    )}
                    {c.targetUrl ? (
                        <>
                            {" "}și trimite publicul către <Filled>{c.targetUrl}</Filled>, prin linkul scurt personal
                            {mine?.trackingLink ? (
                                <>
                                    {" "}<Filled>{mine.trackingLink.path}</Filled>
                                </>
                            ) : (
                                " pe care îl primește la acceptare"
                            )}
                        </>
                    ) : null}
                    .
                </Clause>
            </Article>

            <Article n={6} title="Valoarea contractului">
                {viewer === "BRAND" && c.budget != null ? (
                    <>
                        <Clause n="6.1.">
                            Bugetul total al campaniei este de <Filled>{formatMoney(c.budget)}</Filled>, din care onorariile creatorilor din Anexa 1 însumează{" "}
                            <Filled>{formatMoney(fees)}</Filled>.
                        </Clause>
                        {c.cpm != null && (
                            <Clause n="6.2.">
                                Pentru comparația din rapoarte, costul reclamelor plătite se consideră <Filled>{formatMoney(c.cpm)}</Filled> la 1.000 de afișări.
                            </Clause>
                        )}
                    </>
                ) : (
                    <Clause n="6.1.">
                        Pentru livrabilele din Anexa 1, Creatorul primește un onorariu de <Filled>{formatMoney(mine?.fee ?? 0)}</Filled>, după publicarea tuturor
                        clipurilor.
                    </Clause>
                )}
            </Article>

            <Article n={7} title="Acceptarea și rapoartele">
                <Clause n="7.1.">
                    Oferta devine contract în momentul în care Creatorul o acceptă din contul său BrandScope. Creatorul are la dispoziție 72 de ore pentru răspuns,
                    dar nu mai mult decât termenul din Anexa 1
                    {mine?.expiresAt && mine.status === "INVITED" ? (
                        <>
                            {" "}— adică până la <Filled>{dateTime(mine.expiresAt)}</Filled>
                        </>
                    ) : null}
                    .
                </Clause>
                <Clause n="7.2.">
                    După acceptare, termenii nu se mai modifică. Rezultatele fiecărei postări se raportează automat la 24 de ore și la 7 zile de la publicare.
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
                    name: c.brandName ?? "Brandul",
                    note: c.publishedAt ? `semnat electronic la ${dateTime(c.publishedAt)}` : "ciornă, încă netrimisă",
                    signed: !!c.publishedAt,
                }}
                creator={
                    mine
                        ? {
                              name: accepted ? (mine.creatorName ?? "Creatorul") : mine.status === "DECLINED" ? "refuzat" : "în așteptare",
                              note: accepted && acceptedAt ? `semnat prin acceptare la ${dateTime(acceptedAt)}` : "semnează prin acceptare, din contul BrandScope",
                              signed: accepted,
                          }
                        : {
                              name: `${c.deliverables.filter(d => d.status === "ACCEPTED").length} din ${c.deliverables.length} au semnat`,
                              note: "fiecare creator semnează prin acceptare",
                              signed: c.deliverables.some(d => d.status === "ACCEPTED"),
                          }
                }
            />
        </ContractSheet>
    );
}
