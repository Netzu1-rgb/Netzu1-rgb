import { describe, expect, it } from 'vitest'
import { passwordOk, passwordScore } from './password'

describe('password rules (same as the database)', () => {
  it('needs 8+ characters, upper and lower case, a number and a symbol', () => {
    expect(passwordOk('Viento2026!')).toBe(true)
    expect(passwordOk('Ab1!')).toBe(false) // short
    expect(passwordOk('viento2026!')).toBe(false) // no uppercase
    expect(passwordOk('VIENTO2026!')).toBe(false) // no lowercase
    expect(passwordOk('VientoKite!')).toBe(false) // no number
    expect(passwordOk('Viento2026')).toBe(false) // no symbol
    expect(passwordOk('ñandú 2026')).toBe(false) // no uppercase
  })
  it('counts the rules met for the strength bar', () => {
    expect(passwordScore('')).toBe(0)
    expect(passwordScore('viento')).toBe(0)
    expect(passwordScore('Viento2026!')).toBe(4)
  })
})
