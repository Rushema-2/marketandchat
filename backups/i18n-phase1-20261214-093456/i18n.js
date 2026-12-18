import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

const supportedLanguages = ['en', 'rw', 'fr']

const translations = {
  en: {
    translation: {
      language: 'Language',
      nav: {
        marketplace: 'Marketplace',
        services: 'Services',
        tv: 'NEXUS TV',
        messages: 'Messages',
        favorites: 'Favorites',
        orders: 'My orders',
        referrals: 'Referrals & Rewards',
        products: 'My products',
        profile: 'My Profile',
        dashboard: 'Seller Dashboard',
        notifications: 'Notifications',
        signOut: 'Sign out',
        mainNavigation: 'Main navigation',
        moreOptions: 'More navigation options',
      },
    },
  },
  rw: {
    translation: {
      language: 'Ururimi',
      nav: {
        marketplace: 'Isoko',
        services: 'Serivisi',
        tv: 'NEXUS TV',
        messages: 'Ubutumwa',
        favorites: 'Ibyo nakunze',
        orders: 'Ibyo natumije',
        referrals: 'Gutumira n’ibihembo',
        products: 'Ibicuruzwa byanjye',
        profile: 'Umwirondoro wanjye',
        dashboard: 'Imicungire y’ubucuruzi',
        notifications: 'Amakuru mashya',
        signOut: 'Sohoka',
        mainNavigation: 'Imiyoborere y’ingenzi',
        moreOptions: 'Andi mahitamo',
      },
    },
  },
  fr: {
    translation: {
      language: 'Langue',
      nav: {
        marketplace: 'Marché',
        services: 'Services',
        tv: 'NEXUS TV',
        messages: 'Messages',
        favorites: 'Favoris',
        orders: 'Mes commandes',
        referrals: 'Parrainage et récompenses',
        products: 'Mes produits',
        profile: 'Mon profil',
        dashboard: 'Tableau de bord vendeur',
        notifications: 'Notifications',
        signOut: 'Déconnexion',
        mainNavigation: 'Navigation principale',
        moreOptions: 'Autres options de navigation',
      },
    },
  },
}

let savedLanguage = 'en'

try {
  const storedLanguage = localStorage.getItem('nrn-language')
  if (supportedLanguages.includes(storedLanguage)) {
    savedLanguage = storedLanguage
  }
} catch {
  // Keep English when browser storage is unavailable.
}

i18n.use(initReactI18next).init({
  resources: translations,
  lng: savedLanguage,
  fallbackLng: 'en',
  supportedLngs: supportedLanguages,
  interpolation: {
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
})

i18n.on('languageChanged', (language) => {
  const normalizedLanguage = language.split('-')[0]

  if (supportedLanguages.includes(normalizedLanguage)) {
    try {
      localStorage.setItem('nrn-language', normalizedLanguage)
    } catch {
      // Language still changes for the current session.
    }

    if (typeof document !== 'undefined') {
      document.documentElement.lang = normalizedLanguage
    }
  }
})

export default i18n
