// Tot conținutul paginii de Home, pe secțiuni, în ordinea în care apar.
export const home = {
  hero: {
    eyebrow: 'Platformă AI pentru festivaluri și agenții',
    titleLines: ['Dovada că', 'sponsorizarea', 'a funcționat.'],
    lead: 'BrandScope găsește automat fiecare apariție a unui brand în clipurile publicului și ale creatorilor, o leagă de datele de la stand și generează raportul fiecărui sponsor în 24 de ore.',
    primary: { label: 'Creează cont', to: '/signup' },
    secondary: { label: 'Cum funcționează', href: '#cum-functioneaza' },
    scrollCue: 'Scroll',
    trustedBy: 'Începem cu',
    partners: ['Beach, Please!', 'NIBIRU', 'Talente WBT'],
  },

  problem: {
    eyebrow: 'Problema',
    title: 'Sponsorii plătesc. Rar află ce au primit.',
    body: 'Raportul de după festival ia săptămâni, e făcut manual și e plin de capturi de ecran. Sponsorul nu vede dovezi, iar agenția nu are cu ce să ceară reînnoirea.',
    points: [
      { title: 'Apariții pierdute', body: 'Logo-ul apare în sute de clipuri pe care nimeni nu le numără.' },
      { title: 'Date separate', body: 'Traficul de la stand, vânzările și social media stau în locuri diferite.' },
      { title: 'Rapoarte târzii', body: 'Până ajunge raportul, decizia de reînnoire e deja luată.' },
    ],
  },

  howItWorks: {
    id: 'cum-functioneaza',
    eyebrow: 'Cum funcționează',
    title: 'De la clip la raport, în 24 de ore.',
    steps: [
      { n: '01', title: 'Găsim brandul', body: 'AI-ul detectează logo, produs, mențiune și sentiment în clipurile publicului și ale creatorilor.' },
      { n: '02', title: 'Legăm datele', body: 'Punem clipurile lângă traficul de la stand și datele din cashless.' },
      { n: '03', title: 'Generăm raportul', body: 'Fiecare sponsor primește un raport cu dovezi, interactiv și descărcabil în PDF.' },
      { n: '04', title: 'Propunem reînnoirea', body: 'Raportul vine cu oferta de reînnoire, gata de trimis.' },
    ],
  },

  roles: {
    id: 'conturi',
    eyebrow: 'Trei tipuri de cont',
    title: 'Fiecare vede ce are nevoie.',
    lead: 'Aceleași date, trei perspective, legate între ele.',
    items: [
      {
        key: 'festival',
        name: 'Festival',
        tagline: 'Vezi tot ce se întâmplă, în timp real.',
        points: ['Dashboard cu sponsori, influenceri și profit', 'Trafic live la standuri și heatmap', 'Raport pentru fiecare sponsor'],
        note: 'Conturile se creează de echipa BrandScope.',
      },
      {
        key: 'sponsor',
        name: 'Sponsor',
        tagline: 'Vezi ce a adus fiecare creator.',
        points: ['Urmărești campaniile și analiza clipurilor', 'Rapoarte interactive, export PDF', 'Mesaje scrise cu AI către influenceri', 'Cauți influenceri după notă, urmăritori și nișă'],
        note: 'Te înscrii singur cu email și parolă.',
      },
      {
        key: 'influencer',
        name: 'Influencer',
        tagline: 'Știi exact ce ai de făcut și cum ai performat.',
        points: ['Campaniile tale, cerințe și deadline-uri', 'Bani generați și nota ta', 'Conectezi TikTok, Instagram și YouTube'],
        note: 'Te înscrii singur cu email și parolă.',
      },
    ],
  },

  features: {
    eyebrow: 'Ce poți face',
    title: 'Tot ce trebuie ca să dovedești rezultatul.',
    items: [
      { title: 'Detecție AI', body: 'Logo, produs, mențiune și sentiment, găsite automat în clipuri.' },
      { title: 'Rapoarte cu dovezi', body: 'Fiecare cifră are clipul și momentul din spate.' },
      { title: 'Trafic live', body: 'Evoluția pe parcursul zilei, la fiecare stand.' },
      { title: 'Vânzări în raport', body: 'Datele din PDF-urile sponsorului se combină cu restul.' },
      { title: 'Mesaje cu AI', body: 'Feedback și invitații de re-colaborare, formulate pentru tine.' },
      { title: 'Căutare influenceri', body: 'Filtrezi după notă, urmăritori și nișă.' },
    ],
  },

  live: {
    id: 'live',
    eyebrow: 'Live pe festival',
    title: 'Un clip la 19:00. Un stand mai plin la 22:00.',
    body: 'Un dispozitiv ESP32 la stand numără trecerile în timp real. Punem traficul lângă momentul în care apare clipul și lângă vizualizări, ca să vezi cum a crescut interesul în orele de după postare.',
    example: {
      label: 'Exemplu',
      steps: [
        { time: '19:00', text: 'Clipul apare pe TikTok', value: '~20 persoane / oră' },
        { time: '22:00', text: 'Vizualizările cresc', value: '~60 persoane / oră' },
      ],
      disclaimer: 'Clipul poate contribui la creștere, alături de alți factori.',
    },
    device: { label: 'Dispozitiv', body: 'ESP32 cu carcasă printată 3D, la standul brandului.' },
  },

  roadmap: {
    eyebrow: 'Ce urmează',
    title: 'Ne oprim doar când e gata.',
    items: [
      { phase: 'Acum', title: 'Prima versiune', body: 'Conturi, campanii, rapoarte, Live.' },
      { phase: 'Următorul', title: 'Mai multe platforme', body: 'Date mai bogate din social media.' },
      { phase: 'Apoi', title: 'Mai multe festivaluri', body: 'Comparații între evenimente și sezoane.' },
    ],
  },

  contact: {
    id: 'contact',
    eyebrow: 'Contact',
    title: 'Hai să vorbim despre festivalul tău.',
    body: 'Conturile de festival le creăm noi. Scrie-ne și îți trimitem emailul și codul de acces.',
    cta: { label: 'Scrie-ne', href: 'mailto:hello@brandscope.app' },
  },
} as const
