import { describe, expect, it } from 'vitest'
import { FLAT, heatColor, legend, NO_DATA } from '../src/lib/heat'

describe('heat colors', () => {
  it('grey when flat, green up, red down, dark when there is no data', () => {
    expect(heatColor(0.1, 'd1')).toBe(FLAT)
    expect(heatColor(null, 'd1')).toBe(NO_DATA)
    expect(heatColor(Number.NaN, 'd1')).toBe(NO_DATA)
    expect(heatColor(1, 'd1')).not.toBe(heatColor(-1, 'd1'))
  })
  it('intensity grows with the move and is scaled to the period', () => {
    expect(heatColor(1, 'd1')).not.toBe(heatColor(5, 'd1'))
    // a 5 % move is strong for a day but mild for a year
    expect(heatColor(5, 'd1')).not.toBe(heatColor(5, 'y1'))
    expect(heatColor(5, 'd1')).toBe(heatColor(50, 'd1'))
  })
  it('legend has 7 steps, red to green', () => {
    const l = legend('d1')
    expect(l).toHaveLength(7)
    expect(l[3].color).toBe(FLAT)
    expect(l[0].color).toBe(heatColor(-100, 'd1'))
    expect(l[6].color).toBe(heatColor(100, 'd1'))
  })
})
