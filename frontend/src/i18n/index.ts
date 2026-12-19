import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'

// To add a language: create locales/<code>.json and list it here.
// Bundled rather than fetched, so every language works offline.
const resources = {
  en: { translation: en },
}

export type Language = keyof typeof resources

const FALLBACK: Language = 'en'
const COOKIE = 'lang'
const COOKIE_MAX_AGE_S = 60 * 60 * 24 * 365

/** 'en-US' -> 'en', or undefined if we have no translation for it. */
function toSupported(tag: string | undefined): Language | undefined {
  const code = tag?.toLowerCase().split('-')[0]
  return (Object.keys(resources) as Language[]).find((language) => language === code)
}

function readCookie(): string | undefined {
  return document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1)
}

/** The language chosen in the cookie, else the first supported browser locale, else English. */
function detectLanguage(): Language {
  return [readCookie(), ...navigator.languages].map(toSupported).find(Boolean) ?? FALLBACK
}

/**
 * Switch language and remember the choice.
 * Only an explicit choice is stored: a detected one would stick to English
 * even after the user's own language becomes available.
 */
export async function setLanguage(language: Language): Promise<void> {
  document.cookie = `${COOKIE}=${language}; path=/; max-age=${COOKIE_MAX_AGE_S}; samesite=lax`
  await i18n.changeLanguage(language)
}

i18n.on('languageChanged', (language) => {
  document.documentElement.lang = language
})

void i18n.use(initReactI18next).init({
  resources,
  lng: detectLanguage(),
  fallbackLng: FALLBACK,
  interpolation: { escapeValue: false }, // React already escapes.
})
