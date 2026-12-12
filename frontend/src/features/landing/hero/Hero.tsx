import { useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { INTRO_REVEAL_EVENT, finishIntro, introPending } from "@/features/landing/intro/intro";
import HeroActions from "./HeroActions";
import HeroCopy from "./HeroCopy";
import HeroNav from "./HeroNav";
import HeroStats from "./HeroStats";

// Încearcă ambele variante: schimbi doar `src`.
const VIDEO = "/videos/hero-2-loop.mp4";

export default function Hero() {
    const video = useRef<HTMLVideoElement>(null);
    const hidden = useRef(introPending()); // citit o singură dată: intro-ul rulează doar la prima afișare

    // la intro: videoul stă ascuns, apoi apare în fade up când ecranul negru se retrage; după el pornesc animațiile din hero
    useLayoutEffect(() => {
        const v = video.current;
        if (!v || !hidden.current) return;
        gsap.set(v, { opacity: 0, y: 48 });
        const onReveal = () => gsap.to(v, { opacity: 0.5, y: 0, duration: 0.9, ease: "power2.out", onComplete: finishIntro });
        window.addEventListener(INTRO_REVEAL_EVENT, onReveal, { once: true });
        return () => window.removeEventListener(INTRO_REVEAL_EVENT, onReveal);
    }, []);

    return (
        <section className="relative flex min-h-svh bg-midnight flex-col overflow-hidden px-3 py-8 sm:px-4 sm:py-20">
            <video
                ref={video}
                style={hidden.current ? { opacity: 0 } : undefined}
                className="absolute inset-0 size-full object-cover opacity-50"
                src={VIDEO}
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                aria-hidden="true"
            />

            {/* sus-stânga: statistici · sus-dreapta: linkuri · jos-stânga: wordmark mare + text */}
            <div className="relative mx-auto flex w-full max-w-8xl flex-1 flex-col justify-between p-6 sm:p-8">
                <div className="flex flex-col-reverse gap-8 sm:flex-row sm:items-start sm:justify-between">
                    <HeroStats />

                    <HeroNav />
                </div>

                <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
                    <HeroCopy />
                    <HeroActions />
                </div>
            </div>
        </section>
    );
}
