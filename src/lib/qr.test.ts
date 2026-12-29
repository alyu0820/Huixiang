import { describe, expect, it } from 'vitest'
import { buildQrMatrix } from './qr'

describe('poster QR code', () => {
  it('encodes a GitHub Pages style URL into a square matrix with finder patterns', () => {
    const matrix = buildQrMatrix('https://name.github.io/huixiang/')
    const count = matrix.length
    expect(count).toBeGreaterThanOrEqual(21)
    expect(count % 4).toBe(1)
    expect(matrix.every((row) => row.length === count)).toBe(true)

    // Finder pattern at the top-left corner: 7x7 dark border, light ring, 3x3 core.
    for (let i = 0; i < 7; i += 1) {
      expect(matrix[0][i]).toBe(true)
      expect(matrix[6][i]).toBe(true)
      expect(matrix[i][0]).toBe(true)
      expect(matrix[i][6]).toBe(true)
    }
    for (let i = 1; i <= 5; i += 1) {
      expect(matrix[1][i]).toBe(false)
      expect(matrix[5][i]).toBe(false)
      expect(matrix[i][1]).toBe(false)
      expect(matrix[i][5]).toBe(false)
    }
    for (let row = 2; row <= 4; row += 1) {
      for (let column = 2; column <= 4; column += 1) {
        expect(matrix[row][column]).toBe(true)
      }
    }
    // The top-right and bottom-left finder corners are present too.
    expect(matrix[0][count - 1]).toBe(true)
    expect(matrix[count - 1][0]).toBe(true)

    // Deterministic output for the same payload, different data for another URL.
    expect(buildQrMatrix('https://name.github.io/huixiang/')).toEqual(matrix)
    expect(buildQrMatrix('https://name.github.io/other/')).not.toEqual(matrix)
  })

  it('rejects an empty payload', () => {
    expect(() => buildQrMatrix('   ')).toThrow()
  })
})
