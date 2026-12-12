import { useI18n } from "@/shared/i18n/LanguageContext";
import { PASSWORD_MIN } from "@/features/auth/auth";

// Regulile parolei, verificate pe loc (aceleași ca în backend: passwordPolicy.ts).
// Fiecare regulă se bifează în verde când e îndeplinită, ca nimeni să nu creadă că și-a făcut cont
// când de fapt parola a fost refuzată (și emailul de confirmare n-a mai plecat).

export function passwordProblems(password: string, email = "") {
    const local = email.split("@")[0]?.toLowerCase() ?? "";
    return {
        length: password.length >= PASSWORD_MIN && new TextEncoder().encode(password).length <= 72,
        distinct: new Set(password).size >= 4,
        noEmail: !(local.length >= 4 && password.toLowerCase().includes(local)) && password.toLowerCase() !== email.toLowerCase(),
        noSpaces: password.trim().length === password.length,
    };
}

export const passwordOk = (password: string, email = "") => Object.values(passwordProblems(password, email)).every(Boolean);

export default function PasswordRules({ password, email = "", highlight = false }: { password: string; email?: string; highlight?: boolean }) {
    const { t } = useI18n();
    const ok = passwordProblems(password, email);
    const rules: [boolean, string][] = [
        [ok.length, t.auth.ruleLength(PASSWORD_MIN)],
        [ok.distinct, t.auth.ruleDistinct],
        [ok.noEmail, t.auth.ruleNoEmail],
        [ok.noSpaces, t.auth.ruleNoSpaces],
    ];
    const all = rules.every(([pass]) => pass);

    return (
        <div
            aria-live="polite"
            className={`-mt-2 flex flex-col gap-2 rounded-xl border px-4 py-3 text-sm transition-colors ${
                all && password ? "border-accent/40 bg-accent/5" : highlight ? "border-red-400/60 bg-red-500/5" : "border-paper/15"
            }`}
        >
            <p className="font-medium text-paper/80">{all && password ? t.auth.rulesOk : t.auth.rulesTitle}</p>
            <ul className="flex flex-col gap-1">
                {rules.map(([pass, label]) => (
                    <li key={label} className={`flex items-center gap-2 ${pass && password ? "text-accent" : "text-paper/60"}`}>
                        <span aria-hidden="true" className="w-4 text-center">
                            {pass && password ? "✓" : "○"}
                        </span>
                        <span>
                            {label}
                            <span className="sr-only">{` (${pass && password ? t.auth.ruleMet : t.auth.ruleUnmet})`}</span>
                        </span>
                    </li>
                ))}
            </ul>
            {!all && <p className="text-xs text-paper/50">{t.auth.rulesNote}</p>}
        </div>
    );
}
