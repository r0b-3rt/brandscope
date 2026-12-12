// Punctul unic unde se leagă formularele de backend. Deocamdată simulează un răspuns după o scurtă pauză.
// Când backend-ul e gata, înlocuiești corpul funcțiilor cu apeluri către API (axios) și ai restul gata.

export type Role = "influencer" | "sponsor";

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

export async function login(_data: { email: string; password: string }) {
    await wait(700);
}

// Contul se creează, apoi utilizatorul trebuie să-și verifice emailul înainte de login.
export async function signUp(_data: { role: Role; email: string; password: string }) {
    await wait(900);
}

export async function resendVerification(_data: { email: string }) {
    await wait(500);
}

export async function requestPasswordReset(_data: { email: string }) {
    await wait(800);
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
