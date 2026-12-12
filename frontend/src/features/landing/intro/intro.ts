// Intro-ul de la deschiderea site-ului: ecran negru cu contor, apoi videoul apare în fade up și abia apoi pornește animația din hero.
// Starea e aici, la nivel de modul, ca hero-ul și scena de intro să se sincronizeze fără să-și cunoască codul.
export const INTRO_REVEAL_EVENT = "intro-reveal"; // ecranul negru se retrage: videoul poate apărea
export const INTRO_DONE_EVENT = "intro-done"; // videoul a apărut: pornesc animațiile din hero

const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const loggedIn = typeof window !== "undefined" && !!localStorage.getItem("bs_session"); // utilizatorii logați văd dashboardul, nu prezentarea

// Intro-ul rulează o singură dată pe încărcare, doar când intri pe „/” sus în pagină
let pending = typeof window !== "undefined" && window.location.pathname === "/" && window.location.hash === "" && !reduced && !loggedIn;

export const introPending = () => pending;

// Apelată o singură dată, când videoul a apărut (sau imediat, dacă intro-ul nu rulează)
export function finishIntro() {
    if (!pending) return;
    pending = false;
    window.dispatchEvent(new Event(INTRO_DONE_EVENT));
}

export const revealIntro = () => window.dispatchEvent(new Event(INTRO_REVEAL_EVENT));
