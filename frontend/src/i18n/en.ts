import type { Dict } from "./ro";

// Same shape as ro.ts (TypeScript enforces it). Messages that come from the backend (e.g. password validation errors) stay in Romanian.
export const en: Dict = {
    locale: "en-GB",
    langLabel: "Language",

    nav: {
        main: "Main",
        whatWeDo: "What we do",
        how: "How it works",
        contact: "Contact",
        login: "Login",
        account: "My account",
    },

    hero: {
        stats: ["until your report", "data sources", "account types"],
        tagline:
            "Proof that the sponsorship worked. We automatically find every appearance of the brand in clips, link it to the data from the booth and deliver each sponsor's report within 24 hours.",
        start: "Want to get started? Pick your account type. We create festival accounts ourselves.",
        influencerAccount: "Influencer account",
        sponsorAccount: "Sponsor account",
    },

    whatWeDo: {
        heading: "What we do",
        mark: ".",
        faces: ["Detection", "Data", "Report"],
        steps: [
            { eyebrow: "Step one", title: "We detect the brand in every clip.", text: "The AI finds the logo, product, mention and sentiment in the clips posted by the audience and by creators." },
            { eyebrow: "Step two", title: "We link clips to real data.", text: "We put booth traffic, cashless payments and sales from PDFs side by side, so you see what each appearance brought." },
            { eyebrow: "Step three", title: "We deliver the report in 24 hours.", text: "Every sponsor gets a report with evidence, interactive and downloadable as a PDF, plus the renewal offer." },
        ],
    },

    how: {
        titleLines: ["How it", "works"],
        mark: "?",
        intro: "Three account types, one loop: the festival and the influencers bring the data, the AI links it, and the sponsor gets the report with proof.",
        boxes: [
            { title: "The festival brings the booth data", text: "The BrandScope team creates the account. The festival follows traffic in real time and uploads the sponsors' sales." },
            { title: "The influencer brings the clips", text: "They connect TikTok, Instagram and YouTube and follow the campaign requirements." },
            { title: "The AI connects everything", text: "It finds the brand in the clips and puts it next to the booth traffic and sales." },
            { title: "The sponsor gets the proof", text: "An interactive report, downloadable as a PDF, within 24 hours, with the renewal offer ready to send." },
        ],
    },

    contact: {
        heading: "Contact",
        mark: ".",
        headlineLines: ["Got a", "festival?", "Let's", "talk"],
        text: "For festivals, agencies and brands that want to see what a sponsorship actually brought.",
    },

    email: {
        subject: "BrandScope contact",
        menuLabel: "Email us",
        writeFrom: "Write to us from",
        mailApp: "Email app",
    },

    errors: {
        NETWORK: "We couldn't reach the server. Please try again.",
        UNKNOWN: "Something unexpected happened. Please try again.",
        INTERNAL_ERROR: "Something unexpected happened. Please try again.",
        SERVICE_UNAVAILABLE: "The service is unavailable right now. Please try again.",
        RATE_LIMITED: "Too many attempts. Wait a moment and try again.",
        EMAIL_NOT_VERIFIED: "Confirm your email address from the link we sent you, then sign in.",
        INVALID_TOKEN: "The link has expired or was already used. Request a new one.",
        wrongCredentials: "Wrong email or password.",
        invalidLink: "The link isn't valid. Request a new one.",
    },

    auth: {
        email: "Email",
        password: "Password",
        show: "Show",
        hide: "Hide",
        sending: "Sending…",
        checking: "Checking",
        validEmail: "Enter a valid email address.",
        enterPassword: "Enter your password.",
        passwordMin: (n: number) => `The password must be at least ${n} characters long.`,
        passwordHint: (n: number) => `At least ${n} characters.`,
        signUpLink: "Create account",
        loginLink: "Login",
        home: "Home",
        resendNote: "If that address has an unconfirmed account, we sent the confirmation email again.",
    },

    login: {
        title: "Sign in",
        subtitle: "Welcome back. Use your account email and password.",
        forgot: "Forgot your password?",
        resend: "Resend the confirmation email",
        submit: "Sign in",
        festival: "We create festival accounts ourselves.",
        writeUs: "Write to us",
    },

    signup: {
        title: "Create account",
        roles: {
            influencer: { label: "Influencer", hint: "See your campaigns, what you have to do and how each clip performed.", nameLabel: "Creator name", nameHint: "The name you use on your platforms." },
            sponsor: { label: "Sponsor", hint: "Follow your campaigns, get reports and search for influencers.", nameLabel: "Brand name", nameHint: "The name of the brand you sponsor." },
        },
        accountType: "Account type",
        nameMin: "The name must be at least 2 characters long.",
        submit: (role: string) => `Create ${role} account`,
        verifyNote: "You'll get a confirmation email, and the account is activated once you verify it.",
        verifyTitle: "Check your email",
        verifyText: (email: string, role: string) => ({ before: "We sent a confirmation link to ", email, after: `. Click it to activate your ${role} account.` }),
        resendIn: (s: number) => `Resend email (${s}s)`,
        resendNow: "Resend email",
        resent: "We sent the email again.",
        confirmedAlready: "Already confirmed?",
        goLogin: "Go to login",
        wrongEmail: "Wrong email? Change it",
    },

    forgot: {
        title: "Forgot your password",
        mark: "?",
        subtitle: "Enter your account email and we'll send you a link to set a new password.",
        submit: "Send the link",
        remembered: "Remembered it?",
        backLogin: "Back to login",
        sentTitle: "Check your email",
        sentText: (email: string) => ({ before: "If an account exists for ", email, after: ", we sent you a link to choose a new password. The link is valid for one hour." }),
        sentHint: "Didn't get it? Check your spam folder or try again in a few minutes.",
    },

    verify: {
        checkingText: "We're confirming your email address.",
        okTitle: "Email confirmed",
        okText: (name: string) => ({ before: "The account ", name, after: " is active and you're signed in." }),
        goAccount: "Go to your account",
        errorTitle: "The link doesn't work",
        sendAnother: "Send another link",
        alreadyConfirmed: "Already confirmed?",
        goLogin: "Sign in",
    },

    reset: {
        checkingText: "We're checking the link.",
        title: "New password",
        subtitle: (email: string) => ({ before: "Choose a new password for ", email, after: "." }),
        newPassword: "New password",
        save: "Save password",
        errorTitle: "The link doesn't work",
        requestNew: "Request a new link",
    },

    account: {
        orgLabels: { CREATOR: "Influencer account", BRAND: "Sponsor account", FESTIVAL: "Festival account" },
        greeting: "Hi",
        signedIn: "You're signed in. Your account page is coming soon.",
        rows: { type: "Account type", name: "Name", email: "Email" },
        signOut: "Sign out",
    },

    dash: {
        title: "Dashboard",
        loading: "Loading the dashboard",
        retry: "Try again",
        out: "Sign out",
        sections: "Sections",
        influencerGreeting: (name: string) => `Hi, ${name}. Here's how you're doing.`,
        addCampaign: "Add campaign",
        influencerRole: "Influencer",
        brandRole: "Brand",
        totalEarnings: "Total earnings",
        earningsNote: "From campaigns where you posted everything you had to deliver",
        activeCampaigns: "Active campaigns",
        clipsToDeliver: (n: number) => `${n} ${n === 1 ? "clip" : "clips"} to deliver`,
        nothingToDeliver: "Nothing to deliver right now",
        overallScore: "Overall score",
        avgOfReports: "Average of your reports",
        sampleData: " · sample data",
        bestClip: "Best clip",
        views: " views",
        noClipYet: "No clip measured yet.",
    },

    rail: {
        dashboard: "Dashboard",
        campaigns: "Campaigns",
        messages: "Messages",
        account: "Account",
        soon: "soon",
        signOut: "Sign out",
    },

    chart: {
        title: "Score over time",
        subtitle: "The score of each report, in chronological order",
        empty: "You have no report yet. The score appears once a posted clip is analysed.",
    },

    calendar: {
        weekdays: ["M", "T", "W", "T", "F", "S", "S"],
        prev: "Previous month",
        next: "Next month",
        upcoming: "Upcoming deadlines",
        onDay: (d: string) => `Deadlines on ${d}`,
        noneDay: "No deadline on that day.",
        noneUpcoming: "You have no pending deadlines.",
        handedIn: "Handed in",
        overdue: "Overdue",
        today: "Today",
        inDays: (n: number) => `In ${n} ${n === 1 ? "day" : "days"}`,
    },

    table: {
        title: "My campaigns",
        total: (n: number) => `${n} in total`,
        add: "Add campaign",
        empty: "You don't have any campaign yet. A sponsor assigns one to you and it shows up here.",
        campaign: "Campaign",
        brand: "Brand",
        deadline: "Deadline",
        fee: "Fee",
        status: "Status",
        completed: "Completed",
        posted: "Posted",
        toDeliver: (n: number) => `${n} to deliver`,
    },

    addModal: {
        title: "Add a campaign",
        close: "Close",
        text: "Campaigns are created by sponsors, and they assign them to you. To get one, give the sponsor your account email. As soon as they add you, the campaign shows up in your dashboard.",
        copy: "Copy",
        copied: "Copied",
        unknown: "Don't know a sponsor?",
        writeUs: "Write to us",
        teamHelps: " and the team will help.",
    },

    sponsorDash: {
        greeting: (name: string) => `Hi, ${name}. Here's how your campaigns are doing.`,
        newCampaign: "New campaign",
        invested: "Budget invested",
        investedNote: "In published campaigns",
        active: "Active campaigns",
        drafts: (n: number) => `${n} in draft`,
        noDrafts: "No drafts",
        avgScore: "Average score",
        fromReports: "From the latest reports",
        influencers: "Influencers",
        accepted: " accepted",
        awaiting: (n: number) => `${n} ${n === 1 ? "invitation is" : "invitations are"} awaiting a reply`,
        postedClips: (n: number) => `${n} clips posted`,
    },
};
