// Traducere pe loc: `tr("Română", "English")` întoarce textul în limba curentă.
// Pentru paginile mari (campanii, contract, raport), unde textele stau lângă locul în care se folosesc, nu într-un dicționar.
// Limba o setează LanguageProvider la fiecare randare; componentele care folosesc `tr` trebuie să apeleze `useI18n()`,
// ca să se reactualizeze când se schimbă limba.
let current: "ro" | "en" = "ro";
export const setTrLang = (l: "ro" | "en") => {
    current = l;
};
export const currentLang = () => current;
export const tr = (ro: string, en: string) => (current === "en" ? en : ro);
