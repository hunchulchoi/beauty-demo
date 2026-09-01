import type { Locale, LocalizedText } from '../types'

export function localize(value: LocalizedText, locale: Locale): string {
  const translated = value[locale]?.trim()
  if (translated) return translated

  if (import.meta.env.DEV) {
    console.warn(`Missing ${locale} translation`, value)
  }

  return value.ko
}
