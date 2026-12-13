import { api } from "@/shared/lib/api";

// Contractul cu backend-ul: backend/src/modules/auth (rutele /api/auth/*).

export type Role = "influencer" | "sponsor";
export type OrgType = "BRAND" | "CREATOR" | "FESTIVAL" | "ADMIN";

export interface Me {
    user: { id: string; email: string };
    organization: { id: string; type: OrgType; name: string; niche: string | null };
    role: "OWNER" | "MEMBER";
    canViewStats: boolean;
}

export const PASSWORD_MIN = 10; // la fel ca în backend (passwordPolicy.ts)

const TYPE_OF_ROLE: Record<Role, "CREATOR" | "BRAND"> = { influencer: "CREATOR", sponsor: "BRAND" };

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

// Cont nou (sponsor sau influencer). Backend-ul trimite emailul de confirmare; contul se activează după ce îl verifici.
export const signUp = (d: { role: Role; email: string; password: string; organizationName: string }) =>
    api<{ message: string }>("post", "/auth/signup", {
        email: d.email,
        password: d.password,
        type: TYPE_OF_ROLE[d.role],
        organizationName: d.organizationName,
    });

export const verifyEmail = (token: string) => api<Me>("post", "/auth/verify-email", { token });
export const resendVerification = (email: string) => api<{ message: string }>("post", "/auth/resend-verification", { email });

export const login = (email: string, password: string) => api<Me>("post", "/auth/login", { email, password });
export const logout = () => api<{ message: string }>("post", "/auth/logout");
export const getMe = () => api<Me>("get", "/auth/me");

export const requestPasswordReset = (email: string) => api<{ message: string }>("post", "/auth/forgot-password", { email });
export const checkResetToken = (token: string) => api<{ email: string }>("post", "/auth/reset-password/check", { token });
export const resetPassword = (token: string, password: string) => api<Me>("post", "/auth/reset-password", { token, password });

// Conturile create de echipa BrandScope (festival, admin): prima parolă, din linkul primit pe email
export const checkActivationToken = (token: string) => api<{ email: string; organization: string }>("post", "/auth/activate/check", { token });
export const activateAccount = (token: string, password: string) => api<Me>("post", "/auth/activate", { token, password });

export const ORG_LABEL: Record<OrgType, string> = {
    CREATOR: "Cont influencer",
    BRAND: "Cont brand",
    FESTIVAL: "Cont festival",
    ADMIN: "Admin BrandScope",
};
