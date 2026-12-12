import { useRef } from "react";
import type { ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { HERO_VISIBILITY_EVENT } from "../hooks/replayOnView";

gsap.registerPlugin(ScrollTrigger, useGSAP);

// Exact 3 pași. Cardul stă pe rând stânga → dreapta → stânga, iar textul e mereu pe partea opusă.
const STEPS = [
    {
        eyebrow: "Primul pas",
        title: "Detectăm brandul în fiecare clip.",
        text: "AI-ul găsește logo, produs, mențiune și sentiment în clipurile publicului și ale creatorilor.",
    },
    {
        eyebrow: "Al doilea pas",
        title: "Legăm clipurile de datele reale.",
        text: "Punem alături traficul de la stand, cashless-ul și vânzările din PDF-uri, ca să vezi ce a adus fiecare apariție.",
    },
    {
        eyebrow: "Al treilea pas",
        title: "Livrăm raportul în 24 de ore.",
        text: "Fiecare sponsor primește un raport cu dovezi, interactiv și descărcabil în PDF, plus oferta de reînnoire.",
    },
];

// Fața unui card: etichetă sus, numărul mare la mijloc. (Ilustrațiile vin mai târziu.)
function CardFace({ n, label }: { n: string; label: string }) {
    return (
        <div className="grid size-full place-items-center">
            <span className="absolute left-6 top-6 text-xs font-medium uppercase tracking-widest text-midnight/60">{label}</span>
            <span className="absolute bottom-6 right-6 size-2.5 rounded-full bg-accent" />
            <span className="font-heading text-[clamp(5rem,15vw,13rem)] font-extrabold leading-none tracking-tighter">{n}</span>
        </div>
    );
}

const faceClass = "absolute inset-0 overflow-hidden rounded-3xl bg-paper text-midnight [backface-visibility:hidden]";

// Scroll-ul controlează o singură timeline GSAP (1 unitate = 1svh de scroll).
function build(track: HTMLElement) {
    const stage = track.querySelector<HTMLElement>("[data-stage]")!;

    const ctx = gsap.context(() => {
        const W = stage.clientWidth;
        const H = stage.clientHeight;
        const small = window.matchMedia("(max-width: 1023px)").matches;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        const card = stage.querySelector<HTMLElement>("[data-card]")!;
        const flip = stage.querySelector<HTMLElement>("[data-flip]")!;
        const heading = stage.querySelector<HTMLElement>("[data-heading]")!;
        const heroLayer = stage.querySelector<HTMLElement>("[data-hero-layer]")!;
        const veil = stage.querySelector<HTMLElement>("[data-veil]")!;
        const veilEnd = stage.querySelector<HTMLElement>("[data-veil-end]")!;
        const anchor = track.querySelector<HTMLElement>("[data-anchor]")!;
        const f1 = stage.querySelector<HTMLElement>("[data-f1]")!;
        const f3 = stage.querySelector<HTMLElement>("[data-f3]")!;
        const copies = gsap.utils.toArray<HTMLElement>("[data-copy]", stage);

        const ch = card.offsetHeight;
        const s = small ? 0.72 : 1;
        const slotX = (i: number) => (small ? 0 : (i % 2 === 0 ? -1 : 1) * W * 0.2);
        const slotY = small ? -H / 2 + 72 + (ch * s) / 2 : 0;

        // ---- stări inițiale ----
        gsap.set(card, { xPercent: -50, yPercent: -50, x: slotX(0), y: H * 1.1, rotation: 8, scale: s, autoAlpha: 0 });
        gsap.set(flip, { rotationY: 0, rotationX: 0 }); // fără profil 3D în repaus; înclinarea 3D apare doar la hover
        gsap.set(f3, { autoAlpha: 0 });
        gsap.set(copies, { autoAlpha: 0 });

        const tl = gsap.timeline({ paused: true, defaults: { ease: "none" } });

        const MOVE = 64; // cât durează mutarea cardului
        const HOLD = 55; // cât rămâne pe loc (în care plutește ușor, ca animația să nu se oprească)
        const soft = "power1.inOut";
        const drift = (t: number, dir: number) => {
            tl.to(card, { y: `+=${14 * dir}`, rotation: `+=${1.5 * dir}`, duration: HOLD, ease: "sine.inOut" }, t);
        };

        // ---- 0 · tranziție: vălul negru urcă peste hero (fade de jos în sus) ----
        const VEIL = 60;
        tl.fromTo(veil, { yPercent: 0 }, { yPercent: -95, duration: VEIL, ease: "power1.inOut" }, 0);
        tl.to(heroLayer, { scale: 0.96, duration: VEIL, ease: "power1.in" }, 0); // hero-ul se retrage ușor
        tl.set(heroLayer, { autoAlpha: 0 }, VEIL);

        // titlul „Ce face?” apare înclinat și se îndreaptă în timp ce se face vizibil
        tl.fromTo(
            heading,
            { autoAlpha: 0, rotation: -9, scale: 0.9, yPercent: 8 },
            { autoAlpha: 1, rotation: 0, scale: 1, yPercent: 0, duration: 75, ease: "power2.out" },
            45,
        );
        const HEAD_AT = 120; // aici titlul e complet vizibil: către el duce linkul „Ce face?” din meniu
        anchor.style.top = `${HEAD_AT}svh`;

        // ---- 1 · titlul iese, intră cardul (animația de până acum) ----
        const O = HEAD_AT; // decalaj: tot ce urmează începe după tranziție
        tl.to(heading, { scale: 0.82, autoAlpha: 0, y: -H * 0.1, duration: 38, ease: "power1.in" }, O + 24);
        tl.set(card, { autoAlpha: 1 }, O + 40);
        tl.to(card, { y: slotY, rotation: -4, duration: 60, ease: "power2.out" }, O + 40);
        tl.fromTo(copies[0], { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 28, ease: "power2.out" }, O + 78);
        drift(O + 100, 1);

        // pasul 1 → 2: cardul trece în dreapta și se întoarce pe spate
        const t1 = O + 100 + HOLD;
        tl.to(copies[0], { autoAlpha: 0, y: -40, duration: 20, ease: "power1.in" }, t1);
        tl.to(card, { x: slotX(1), y: slotY, rotation: 4, duration: MOVE, ease: soft }, t1);
        tl.to(flip, { rotationY: 180, duration: MOVE, ease: soft }, t1);
        tl.fromTo(copies[1], { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 28, ease: "power2.out" }, t1 + 38);
        drift(t1 + MOVE, -1);

        // pasul 2 → 3: cardul revine în stânga și se întoarce pe față, cu conținut nou
        const t2 = t1 + MOVE + HOLD;
        tl.to(copies[1], { autoAlpha: 0, y: -40, duration: 20, ease: "power1.in" }, t2);
        tl.to(card, { x: slotX(2), y: slotY, rotation: -4, duration: MOVE, ease: soft }, t2);
        tl.to(flip, { rotationY: 360, duration: MOVE, ease: soft }, t2);
        tl.set(f1, { autoAlpha: 0 }, t2 + MOVE / 2); // schimbăm fața exact când cardul e văzut din muchie
        tl.set(f3, { autoAlpha: 1 }, t2 + MOVE / 2);
        tl.fromTo(copies[2], { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 28, ease: "power2.out" }, t2 + 38);
        drift(t2 + MOVE, 1);

        // ---- final: vălul negru urcă din nou și acoperă cardurile; urmează „Cum funcționează?” ----
        tl.fromTo(veilEnd, { yPercent: 0 }, { yPercent: -95, duration: 60, ease: "power1.inOut" }, t2 + MOVE + 40);
        tl.to({}, { duration: 10 }); // pauză scurtă după ce ecranul e acoperit

        const total = tl.duration();
        track.style.height = `${total + 100}svh`;
        let heroVisible = true;

        ScrollTrigger.create({
            trigger: track,
            start: "top top",
            end: "bottom bottom",
            scrub: reduced ? true : 1.2,
            animation: tl,
            onUpdate: self => {
                // hero-ul e „vizibil” cât timp vălul nu l-a acoperit aproape complet
                const visible = self.progress * total < 52;
                if (visible !== heroVisible) {
                    heroVisible = visible;
                    window.dispatchEvent(new CustomEvent(HERO_VISIBILITY_EVENT, { detail: visible }));
                }
            },
        });
    }, stage);

    return () => {
        ctx.revert();
        track.style.height = "";
    };
}

export default function WhatWeDo({ hero }: { hero: ReactNode }) {
    const ref = useRef<HTMLElement>(null);

    useGSAP(
        () => {
            const track = ref.current!;
            let cleanup = build(track);
            let w = window.innerWidth;
            let timer = 0;

            // reconstruiește doar când se schimbă lățimea (nu la bara de adrese de pe mobil)
            const onResize = () => {
                window.clearTimeout(timer);
                timer = window.setTimeout(() => {
                    if (window.innerWidth !== w) {
                        w = window.innerWidth;
                        cleanup();
                        cleanup = build(track);
                    } else ScrollTrigger.refresh();
                }, 200);
            };
            window.addEventListener("resize", onResize);
            document.fonts?.ready.then(() => ScrollTrigger.refresh());

            return () => {
                window.removeEventListener("resize", onResize);
                window.clearTimeout(timer);
                cleanup();
            };
        },
        { scope: ref },
    );

    // hover: cardul se înclină 3D după cursor și strălucește în zona unde e cursorul
    useGSAP(
        () => {
            if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
            const card = ref.current!.querySelector<HTMLElement>("[data-card]")!;
            const tilt = card.querySelector<HTMLElement>("[data-tilt]")!;
            const MAX = 17; // înclinarea 3D maximă (în colțuri), în grade
            // curbă neliniară: aproape de centru cardul e calm, spre margini și colțuri se înclină tot mai mult
            const curve = (d: number) => Math.sign(d) * Math.abs(d) ** 1.6;

            const onMove = (e: PointerEvent) => {
                const r = card.getBoundingClientRect();
                const px = gsap.utils.clamp(0, 1, (e.clientX - r.left) / r.width);
                const py = gsap.utils.clamp(0, 1, (e.clientY - r.top) / r.height);
                card.style.setProperty("--px", `${px * 100}%`);
                card.style.setProperty("--py", `${py * 100}%`);
                gsap.to(tilt, { rotationY: curve((px - 0.5) * 2) * MAX, rotationX: -curve((py - 0.5) * 2) * MAX, duration: 0.5, ease: "power3.out", overwrite: "auto" });
            };
            const onLeave = () => {
                gsap.to(tilt, { rotationX: 0, rotationY: 0, duration: 0.9, ease: "elastic.out(1, 0.5)", overwrite: "auto" });
            };

            card.addEventListener("pointermove", onMove);
            card.addEventListener("pointerleave", onLeave);
            return () => {
                card.removeEventListener("pointermove", onMove);
                card.removeEventListener("pointerleave", onLeave);
            };
        },
        { scope: ref },
    );

    return (
        <section ref={ref} className="relative">
            {/* punctul spre care duce linkul „Ce face?”; poziția o setează animația */}
            <span data-anchor id="ce-face" aria-hidden="true" className="absolute left-0 top-0 h-px w-px" />

            <div data-stage className="pointer-events-none sticky top-0 h-svh overflow-hidden">
                {/* hero-ul, fixat în aceeași scenă ca să poată fi acoperit de văl */}
                <div data-hero-layer className="pointer-events-auto absolute inset-0 overflow-hidden">
                    {hero}
                </div>

                {/* vălul negru care urcă peste hero */}
                <div data-veil className="veil absolute inset-x-0 top-full h-[200%]" />

                {/* titlul mare */}
                <div data-heading className="absolute inset-0 grid place-items-center">
                    <h2 className="font-heading whitespace-nowrap text-[min(12vw,11rem)] font-extrabold leading-none tracking-tighter">
                        Ce face<span className="text-accent">?</span>
                    </h2>
                </div>

                {/* textele pașilor, pe partea opusă cardului, lipite de centru */}
                <div className="pointer-events-none absolute inset-0 mx-auto grid max-w-8xl grid-cols-1 items-end px-6 pb-10 sm:px-8 lg:grid-cols-2 lg:items-center lg:pb-0">
                    {STEPS.map((st, i) => (
                        <div
                            key={st.eyebrow}
                            data-copy
                            className={`invisible col-start-1 row-start-1 flex flex-col gap-5 lg:max-w-xl xl:max-w-2xl ${
                                i % 2 === 0
                                    ? "lg:col-start-2 lg:justify-self-start lg:pl-4"
                                    : "lg:col-start-1 lg:justify-self-end lg:pr-4"
                            }`}
                        >
                            <p className="flex items-center gap-3 text-xs font-medium uppercase tracking-widest text-paper/60 sm:text-sm">
                                <span className="h-4 w-0.5 bg-accent" />
                                {st.eyebrow}
                            </p>
                            <h3 className="font-heading text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">{st.title}</h3>
                            <p className="text-lg text-paper/60 sm:text-xl">{st.text}</p>
                        </div>
                    ))}
                </div>

                {/* un singur card, care se mută și se întoarce */}
                <div
                    data-card
                    className="pointer-events-auto invisible absolute left-1/2 top-1/2 cursor-pointer aspect-[3/4] w-[clamp(16rem,34vw,34rem)] [perspective:1400px]"
                >
                    <div data-tilt className="size-full [transform-style:preserve-3d]">
                    <div data-flip className="relative size-full [transform-style:preserve-3d]">
                        <div className={faceClass}>
                            <div data-f1 className="absolute inset-0">
                                <CardFace n="01" label="Detecție" />
                            </div>
                            <div data-f3 className="absolute inset-0">
                                <CardFace n="03" label="Raport" />
                            </div>
                            <div className="card-glare" />
                        </div>
                        <div className={`${faceClass} [transform:rotateY(180deg)]`}>
                            <CardFace n="02" label="Date" />
                            <div className="card-glare card-glare-back" />
                        </div>
                    </div>
                    </div>
                </div>

                {/* vălul de la final, peste carduri */}
                <div data-veil-end className="veil absolute inset-x-0 top-full h-[200%]" />
            </div>
        </section>
    );
}
