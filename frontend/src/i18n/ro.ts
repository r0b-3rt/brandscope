// Toate textele site-ului, în română. `en.ts` trebuie să aibă exact aceeași formă (o verifică TypeScript).
// Mesajele care vin din backend (ex. erorile de validare ale parolei) rămân în română.
export const ro = {
    locale: "ro-RO",
    langLabel: "Limba",

    nav: {
        main: "Principal",
        whatWeDo: "Ce face?",
        how: "Cum funcționează?",
        contact: "Contact",
        login: "Login",
        account: "Contul meu",
    },

    hero: {
        stats: ["până la raport", "surse de date", "tipuri de cont"],
        tagline:
            "Dovada că sponsorizarea a funcționat. Găsim automat fiecare apariție a brandului în clipuri, o legăm de datele de la stand și livrăm raportul fiecărui sponsor în 24 de ore.",
        start: "Vrei să începi? Alege tipul de cont. Conturile de festival le creăm noi.",
        influencerAccount: "Cont influencer",
        sponsorAccount: "Cont sponsor",
    },

    whatWeDo: {
        heading: "Ce face",
        mark: "?",
        faces: ["Detecție", "Date", "Raport"],
        steps: [
            { eyebrow: "Primul pas", title: "Detectăm brandul în fiecare clip.", text: "AI-ul găsește logo, produs, mențiune și sentiment în clipurile publicului și ale creatorilor." },
            { eyebrow: "Al doilea pas", title: "Legăm clipurile de datele reale.", text: "Punem alături traficul de la stand, cashless-ul și vânzările din PDF-uri, ca să vezi ce a adus fiecare apariție." },
            { eyebrow: "Al treilea pas", title: "Livrăm raportul în 24 de ore.", text: "Fiecare sponsor primește un raport cu dovezi, interactiv și descărcabil în PDF, plus oferta de reînnoire." },
        ],
    },

    how: {
        titleLines: ["Cum", "funcționează"],
        mark: "?",
        intro: "Trei tipuri de cont, un singur circuit: festivalul și influencerii aduc datele, AI-ul le leagă, iar sponsorul primește raportul cu dovezi.",
        boxes: [
            { title: "Festivalul aduce datele de la stand", text: "Echipa BrandScope creează contul. Festivalul urmărește traficul în timp real și încarcă vânzările sponsorilor." },
            { title: "Influencerul aduce clipurile", text: "Își conectează TikTok, Instagram și YouTube și urmează cerințele campaniei." },
            { title: "AI-ul leagă totul", text: "Găsește brandul în clipuri și îl pune lângă traficul și vânzările de la stand." },
            { title: "Sponsorul primește dovada", text: "Un raport interactiv, descărcabil în PDF, în 24 de ore, cu oferta de reînnoire gata de trimis." },
        ],
    },

    contact: {
        heading: "Contact",
        mark: ".",
        headlineLines: ["Ai un", "festival?", "Hai să", "vorbim"],
        text: "Pentru festivaluri, agenții și branduri care vor să vadă ce a adus, de fapt, o sponsorizare.",
    },

    email: {
        subject: "Contact BrandScope",
        menuLabel: "Scrie-ne un email",
        writeFrom: "Scrie-ne din",
        mailApp: "Aplicația de email",
    },

    errors: {
        NETWORK: "Nu ne-am putut conecta la server. Încearcă din nou.",
        UNKNOWN: "A apărut o eroare neașteptată. Încearcă din nou.",
        INTERNAL_ERROR: "A apărut o eroare neașteptată. Încearcă din nou.",
        SERVICE_UNAVAILABLE: "Serviciul nu este disponibil momentan. Încearcă din nou.",
        RATE_LIMITED: "Prea multe încercări. Așteaptă puțin și încearcă din nou.",
        EMAIL_NOT_VERIFIED: "Confirmă-ți adresa de email din linkul primit, apoi intră în cont.",
        INVALID_TOKEN: "Linkul a expirat sau a fost deja folosit. Cere unul nou.",
        wrongCredentials: "Email sau parolă greșită.",
        invalidLink: "Linkul nu e valid. Cere unul nou.",
    },

    auth: {
        email: "Email",
        password: "Parolă",
        show: "Arată",
        hide: "Ascunde",
        sending: "Se trimite…",
        checking: "Se verifică",
        validEmail: "Introdu o adresă de email validă.",
        enterPassword: "Introdu parola.",
        passwordMin: (n: number) => `Parola trebuie să aibă cel puțin ${n} caractere.`,
        passwordHint: (n: number) => `Cel puțin ${n} caractere.`,
        signUpLink: "Creează cont",
        loginLink: "Login",
        home: "Acasă",
        resendNote: "Dacă adresa are un cont neconfirmat, ți-am trimis din nou emailul de confirmare.",
    },

    login: {
        title: "Intră în cont",
        subtitle: "Bine ai revenit. Folosește emailul și parola contului tău.",
        forgot: "Ai uitat parola?",
        resend: "Retrimite emailul de confirmare",
        submit: "Intră în cont",
        festival: "Conturile de festival le creăm noi.",
        writeUs: "Scrie-ne",
    },

    signup: {
        title: "Creează cont",
        roles: {
            influencer: { label: "Influencer", hint: "Vezi campaniile, ce ai de făcut și cum a mers fiecare clip.", nameLabel: "Nume de creator", nameHint: "Numele sub care apari pe platforme." },
            sponsor: { label: "Sponsor", hint: "Urmărești campaniile, primești rapoarte și cauți influenceri.", nameLabel: "Numele brandului", nameHint: "Numele brandului pe care îl sponsorizezi." },
        },
        accountType: "Tipul de cont",
        nameMin: "Numele trebuie să aibă cel puțin 2 caractere.",
        submit: (role: string) => `Creează cont de ${role}`,
        verifyNote: "Vei primi un email de confirmare, iar contul se activează după ce îl verifici.",
        verifyTitle: "Verifică-ți emailul",
        verifyText: (email: string, role: string) => ({ before: "Ți-am trimis un link de confirmare la ", email, after: `. Apasă pe el ca să-ți activezi contul de ${role}.` }),
        resendIn: (s: number) => `Retrimite emailul (${s}s)`,
        resendNow: "Retrimite emailul",
        resent: "Am trimis din nou emailul.",
        confirmedAlready: "Ai confirmat deja?",
        goLogin: "Mergi la login",
        wrongEmail: "Ai greșit emailul? Schimbă-l",
    },

    forgot: {
        title: "Ai uitat parola",
        mark: "?",
        subtitle: "Scrie emailul contului și îți trimitem un link pentru o parolă nouă.",
        submit: "Trimite linkul",
        remembered: "Ți-ai amintit?",
        backLogin: "Înapoi la login",
        sentTitle: "Verifică-ți emailul",
        sentText: (email: string) => ({ before: "Dacă există un cont pentru ", email, after: ", ți-am trimis un link pentru a-ți alege o parolă nouă. Linkul e valabil o oră." }),
        sentHint: "Nu l-ai primit? Verifică și în Spam sau încearcă din nou peste câteva minute.",
    },

    verify: {
        checkingText: "Confirmăm adresa ta de email.",
        okTitle: "Email confirmat",
        okText: (name: string) => ({ before: "Contul ", name, after: " e activ, iar tu ești autentificat." }),
        goAccount: "Mergi în cont",
        errorTitle: "Linkul nu merge",
        sendAnother: "Trimite alt link",
        alreadyConfirmed: "Ai confirmat deja?",
        goLogin: "Intră în cont",
    },

    reset: {
        checkingText: "Verificăm linkul.",
        title: "Parolă nouă",
        subtitle: (email: string) => ({ before: "Alege o parolă nouă pentru ", email, after: "." }),
        newPassword: "Parolă nouă",
        save: "Salvează parola",
        errorTitle: "Linkul nu merge",
        requestNew: "Cere un link nou",
    },

    account: {
        orgLabels: { CREATOR: "Cont influencer", BRAND: "Cont sponsor", FESTIVAL: "Cont festival" },
        greeting: "Salut",
        signedIn: "Ești autentificat. Pagina contului tău vine în curând.",
        rows: { type: "Tip de cont", name: "Nume", email: "Email" },
        signOut: "Deconectează-te",
    },

    dash: {
        title: "Dashboard",
        loading: "Se încarcă dashboard-ul",
        retry: "Încearcă din nou",
        out: "Ieși",
        sections: "Secțiuni",
        influencerGreeting: (name: string) => `Salut, ${name}. Iată cum stai.`,
        addCampaign: "Adaugă campanie",
        influencerRole: "Influencer",
        brandRole: "Brand",
        totalEarnings: "Câștiguri totale",
        earningsNote: "Din campaniile în care ai postat tot ce aveai de livrat",
        activeCampaigns: "Campanii active",
        clipsToDeliver: (n: number) => `${n} ${n === 1 ? "clip" : "clipuri"} de livrat`,
        nothingToDeliver: "Nimic de livrat acum",
        overallScore: "Scor general",
        avgOfReports: "Media rapoartelor tale",
        sampleData: " · date de exemplu",
        bestClip: "Cel mai bun clip",
        views: " vizualizări",
        noClipYet: "Încă niciun clip măsurat.",
    },

    rail: {
        dashboard: "Dashboard",
        campaigns: "Campanii",
        messages: "Mesaje",
        account: "Cont",
        soon: "curând",
        signOut: "Deconectează-te",
    },

    chart: {
        title: "Evoluția scorului",
        subtitle: "Nota fiecărui raport, în ordine cronologică",
        empty: "Nu ai încă niciun raport. Nota apare după ce un clip postat e analizat.",
    },

    calendar: {
        weekdays: ["L", "Ma", "Mi", "J", "V", "S", "D"],
        prev: "Luna anterioară",
        next: "Luna următoare",
        upcoming: "Termene apropiate",
        onDay: (d: string) => `Termene pe ${d}`,
        noneDay: "Niciun termen în ziua asta.",
        noneUpcoming: "Nu ai termene în așteptare.",
        handedIn: "Predat",
        overdue: "Depășit",
        today: "Azi",
        inDays: (n: number) => `În ${n} ${n === 1 ? "zi" : "zile"}`,
    },

    table: {
        title: "Campaniile mele",
        total: (n: number) => `${n} în total`,
        add: "Adaugă campanie",
        empty: "Încă nu ai nicio campanie. Un sponsor ți-o alocă, iar ea apare aici.",
        campaign: "Campanie",
        brand: "Brand",
        deadline: "Termen",
        fee: "Onorariu",
        status: "Stare",
        completed: "Finalizată",
        posted: "Postat",
        toDeliver: (n: number) => `${n} de livrat`,
    },

    addModal: {
        title: "Adaugă o campanie",
        close: "Închide",
        text: "Campaniile le creează sponsorii, iar ei ți le alocă. Ca să primești una, dă-i sponsorului emailul contului tău. Imediat ce te adaugă, campania apare în dashboard.",
        copy: "Copiază",
        copied: "Copiat",
        unknown: "Nu cunoști un sponsor?",
        writeUs: "Scrie-ne",
        teamHelps: ", iar echipa te ajută.",
    },

    sponsorDash: {
        greeting: (name: string) => `Salut, ${name}. Iată cum stau campaniile tale.`,
        newCampaign: "Campanie nouă",
        invested: "Buget investit",
        investedNote: "În campaniile publicate",
        active: "Campanii active",
        drafts: (n: number) => `${n} în ciornă`,
        noDrafts: "Nicio ciornă",
        avgScore: "Scor mediu",
        fromReports: "Din ultimele rapoarte",
        influencers: "Influenceri",
        accepted: " au acceptat",
        awaiting: (n: number) => `${n} ${n === 1 ? "invitație așteaptă" : "invitații așteaptă"} răspuns`,
        postedClips: (n: number) => `${n} clipuri postate`,
    },
};

export type Dict = typeof ro;
