import axios from "axios";

// Toate cererile merg la /api (în dezvoltare, Vite le trimite la backend pe portul 4000), cu cookie-ul de sesiune.
const http = axios.create({ baseURL: "/api", withCredentials: true, timeout: 15000 });

export type FieldIssue = { path: string; message: string };

// Eroarea unificată a API-ului: backend-ul răspunde cu { error: { code, message, details? } }
export class ApiError extends Error {
    status: number;
    code: string;
    details?: FieldIssue[];

    constructor(status: number, code: string, message: string, details?: FieldIssue[]) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.code = code;
        this.details = details;
    }
}

const NETWORK = "Nu ne-am putut conecta la server. Încearcă din nou.";
const UNKNOWN = "A apărut o eroare neașteptată. Încearcă din nou.";

function toApiError(e: unknown): ApiError {
    if (axios.isAxiosError(e)) {
        const body = e.response?.data as { error?: { code?: string; message?: string; details?: unknown } } | undefined;
        if (body?.error?.code) {
            const details = Array.isArray(body.error.details) ? (body.error.details as FieldIssue[]) : undefined;
            return new ApiError(e.response!.status, body.error.code, body.error.message ?? UNKNOWN, details);
        }
        if (!e.response) return new ApiError(0, "NETWORK", NETWORK);
        return new ApiError(e.response.status, "UNKNOWN", UNKNOWN);
    }
    return new ApiError(0, "UNKNOWN", UNKNOWN);
}

export async function api<T>(method: "get" | "post" | "patch" | "delete", url: string, data?: unknown): Promise<T> {
    try {
        const res = await http.request<{ data: T }>({ method, url, data });
        return res.data.data;
    } catch (e) {
        throw toApiError(e);
    }
}

// Erorile de validare ale backend-ului, grupate pe câmp: { password: "…", email: "…" }
export function fieldErrors(err: unknown): Record<string, string> {
    const out: Record<string, string> = {};
    if (err instanceof ApiError && err.code === "VALIDATION_ERROR") {
        for (const d of err.details ?? []) if (d.path && !out[d.path]) out[d.path] = d.message;
    }
    return out;
}

export const errorMessage = (err: unknown) => (err instanceof ApiError ? err.message : UNKNOWN);

// Încărcare de fișier (multipart), cu progres. Clipurile pot fi mari: fără limită scurtă de timp.
export async function apiUpload<T>(url: string, form: FormData, onProgress?: (fraction: number) => void): Promise<T> {
    try {
        const res = await http.post<{ data: T }>(url, form, {
            timeout: 0,
            onUploadProgress: e => onProgress?.(e.total ? e.loaded / e.total : 0),
        });
        return res.data.data;
    } catch (e) {
        throw toApiError(e);
    }
}
