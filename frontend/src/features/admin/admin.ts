import { api } from "@/shared/lib/api";

// Contractul cu backend-ul: backend/src/modules/admin. Doar echipa BrandScope.

export interface AdminFestival {
    id: string;
    name: string;
    startsAt: string | null;
    endsAt: string | null;
    createdAt: string | null;
    members: { email: string | null; role: "OWNER" | "MEMBER"; activated: boolean }[];
}

export const getAdminFestivals = () => api<AdminFestival[]>("get", "/admin/festivals");
export const createFestival = (body: { name: string; adminEmail: string; startsAt?: string | null; endsAt?: string | null }) =>
    api<{ email: string; organizationId: string; organizationName: string; activationLink?: string }>("post", "/admin/festivals", body);
export const resendActivation = (id: string) => api<{ email: string; activationLink?: string }>("post", `/admin/festivals/${id}/resend-activation`, {});
