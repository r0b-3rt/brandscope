// Texte globale: navbar, footer, butoane, mesaje comune. Modifici aici, nu în componente.
export const site = {
  brand: { name: 'BrandScope', short: 'brandscope', tagline: 'Dovada că sponsorizarea a funcționat.' },

  nav: {
    links: [
      { label: 'Cum funcționează', href: '#cum-functioneaza' },
      { label: 'Conturi', href: '#conturi' },
      { label: 'Live', href: '#live' },
      { label: 'Contact', href: '#contact' },
    ],
    login: { label: 'Login', to: '/login' },
    cta: { label: 'Creează cont', to: '/signup' },
    openMenu: 'Deschide meniul',
    closeMenu: 'Închide meniul',
    menuTitle: 'Meniu',
    homeLabel: 'BrandScope, pagina principală',
  },

  buttons: {
    learnMore: 'Află mai multe',
    contactUs: 'Scrie-ne',
    seeDemo: 'Vezi demo-ul',
  },

  footer: {
    note: 'Construit pentru festivaluri, agenții și branduri.',
    legal: `© ${new Date().getFullYear()} BrandScope. Toate drepturile rezervate.`,
    links: [
      { label: 'Login', to: '/login' },
      { label: 'Creează cont', to: '/signup' },
    ],
  },

  contact: {
    email: 'hello@brandscope.app',
    partners: 'Beach, Please! · NIBIRU · WBT',
  },

  notFound: { title: 'Pagina nu există', body: 'Link-ul e greșit sau pagina a fost mutată.', back: 'Înapoi acasă' },
  comingSoon: { title: 'În curând', body: 'Această pagină e în lucru.', back: 'Înapoi acasă' },
} as const
