// Apelează `onEnter` când hero-ul devine vizibil și `onLeave` când dispare (pornește/resetează animațiile).
// Două surse: IntersectionObserver (încărcare, ieșire din pagină) și evenimentul "hero-visibility",
// trimis de scena fixată când vălul negru acoperă hero-ul sau se retrage. Returnează funcția de oprire.
export const HERO_VISIBILITY_EVENT = "hero-visibility";

export function replayOnView(el: Element, onEnter: () => void, onLeave: () => void, threshold = 0.4) {
    const io = new IntersectionObserver(
        ([entry]) => (entry.isIntersecting ? onEnter() : onLeave()),
        { threshold },
    );
    io.observe(el);

    const onVisibility = (e: Event) => ((e as CustomEvent<boolean>).detail ? onEnter() : onLeave());
    window.addEventListener(HERO_VISIBILITY_EVENT, onVisibility);

    return () => {
        io.disconnect();
        window.removeEventListener(HERO_VISIBILITY_EVENT, onVisibility);
    };
}
