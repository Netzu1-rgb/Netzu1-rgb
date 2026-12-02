import { describe, expect, it } from 'vitest'
import { SCHOOL, schoolOffsetMin, schoolUtcLabel, storageKey } from './school'
import { setLanguage, t } from './i18n'
import { en, es, pt, type Key } from './i18n/messages'

describe('the school this copy is built for (schools/truevento)', () => {
  it('keeps the names already on the phones, so nobody is signed out', () => {
    expect(storageKey('alumnos-auth')).toBe('truevento-alumnos-auth')
    expect(storageKey('lang')).toBe('truevento-lang')
  })

  it('knows its clock: Ceará is UTC−3 all year', () => {
    expect(schoolOffsetMin(new Date('2026-01-15T12:00:00Z'))).toBe(-180)
    expect(schoolOffsetMin(new Date('2026-07-15T12:00:00Z'))).toBe(-180)
    expect(schoolUtcLabel()).toBe('UTC−3')
  })

  it('fills the school in every text, in every language', () => {
    for (const lang of ['es', 'pt', 'en'] as const) {
      setLanguage(lang)
      for (const key of Object.keys({ ...es, ...pt, ...en }) as Key[]) {
        expect(t(key), key).not.toMatch(/\{(school|schoolFull|app|trip|tripText|region|email|utc)\}/)
      }
    }
    setLanguage('es')
  })

  it('says the same as before for Truevento', () => {
    setLanguage('es')
    expect(t('progress.since', { date: 'x' })).toBe('En TRUEVENTO desde x')
    expect(t('trip.title')).toBe('Full day en la lagoa')
    expect(t('wind.tz')).toBe('Horarios de Ceará (UTC−3)')
    expect(t('recover.waText', { user: 'ana' })).toBe('Hola, olvidé mi contraseña de la app Truevento. Mi usuario es: ana')
    setLanguage('en')
    expect(t('wa.tripMsg', { me: 'Ana', day: 'Sunday', extra: '' })).toContain('the Full day at the lagoon')
    setLanguage('es')
    expect(SCHOOL.spot.name).toBe('Ilha do Guajirú')
  })
})
