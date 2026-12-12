import { INTRO_DONE_EVENT, introPending } from "@/features/landing/intro/intro";

// Apelează `onEnter` când hero-ul devine vizibil și `onLeave` când dispare (pornește/resetează animațiile).
// Două surse: IntersectionObserver (încărcare, ieșire din pagină) și evenimentul "hero-visibility",
// trimis de scena fixată când vălul negru acoperă hero-ul sau se retrage. Returnează funcția de oprire.
export const HERO_VISIBILITY_EVENT = "hero-visibility";

export function replayOnView(el: Element, onEnter: () => void, onLeave: () => void, threshold = 0.4) {
    // cât ține intro-ul, animațiile așteaptă; când se termină pornesc, dacă hero-ul e în continuare vizibil
    let visible = false;
    const enter = () => {
        visible = true;
        if (!introPending()) onEnter();
    };
    const leave = () => {
        visible = false;
        onLeave();
    };

    const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? enter() : leave()), { threshold });
    io.observe(el);

    const onVisibility = (e: Event) => ((e as CustomEvent<boolean>).detail ? enter() : leave());
    const onIntroDone = () => visible && onEnter();
    window.addEventListener(HERO_VISIBILITY_EVENT, onVisibility);
    window.addEventListener(INTRO_DONE_EVENT, onIntroDone);

    return () => {
        io.disconnect();
        window.removeEventListener(HERO_VISIBILITY_EVENT, onVisibility);
        window.removeEventListener(INTRO_DONE_EVENT, onIntroDone);
    };
}
