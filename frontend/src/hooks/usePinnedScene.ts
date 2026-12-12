import type { RefObject } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

// Rulează `build(track)` la montare și o reconstruiește când se schimbă lățimea ferestrei (nu la bara de adrese de pe mobil).
// `build` returnează funcția de curățare.
export function usePinnedScene(ref: RefObject<HTMLElement | null>, build: (track: HTMLElement) => () => void) {
    useGSAP(
        () => {
            const track = ref.current!;
            let cleanup = build(track);
            let w = window.innerWidth;
            let timer = 0;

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
}
