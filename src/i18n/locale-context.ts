import { createContext } from 'react'

import { type Locale, type Messages } from '@/i18n/messages'

export interface LocaleContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: Messages
}

export const LocaleContext = createContext<LocaleContextValue | null>(null)
