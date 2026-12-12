import { useEffect } from "react";
import { useLocation } from "react-router-dom";

// La schimbarea paginii, începem de sus (altfel pagina de login ar apărea derulată ca pagina de unde ai venit)
export default function ScrollToTop() {
    const { pathname } = useLocation();
    useEffect(() => {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    }, [pathname]);
    return null;
}
