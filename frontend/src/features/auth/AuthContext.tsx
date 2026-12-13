import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ApiError } from "@/shared/lib/api";
import { getMe, logout } from "./auth";
import type { Me } from "./auth";

type AuthState = {
    user: Me | null;
    loading: boolean; // true cât timp verificăm dacă există deja o sesiune
    setUser: (me: Me | null) => void;
    signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

// Sesiunea vine dintr-un cookie httpOnly: o aflăm întrebând backend-ul (GET /auth/me).
export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<Me | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let alive = true;
        getMe()
            .then(me => alive && setUser(me))
            .catch(e => {
                // 401 = nu ești autentificat (normal). Alte erori (server oprit) lasă pagina publică să funcționeze.
                if (!(e instanceof ApiError && e.status === 401)) console.warn("Nu am putut verifica sesiunea:", e);
            })
            .finally(() => alive && setLoading(false));
        return () => {
            alive = false;
        };
    }, []);

    // semn în browser că există o sesiune: pagina „/” știe să arate scheletul dashboardului, nu prezentarea, cât verificăm
    useEffect(() => {
        if (loading) return;
        if (user) localStorage.setItem("bs_session", "1");
        else localStorage.removeItem("bs_session");
    }, [user, loading]);

    // Deconectarea duce întotdeauna la „/”, sus în pagina de prezentare (încărcare curată, cu intro-ul), chiar dacă cererea către server eșuează.
    const signOut = useCallback(async () => {
        try {
            await logout();
        } catch {
            /* sesiunea locală se închide oricum */
        } finally {
            setUser(null);
            localStorage.removeItem("bs_session");
            window.location.replace("/");
        }
    }, []);

    const value = useMemo(() => ({ user, loading, setUser, signOut }), [user, loading, signOut]);
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth trebuie folosit în interiorul <AuthProvider>");
    return ctx;
}
