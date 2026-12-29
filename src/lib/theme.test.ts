import { describe, expect, it } from 'vitest'
import { PERSONAS, PERSONA_VERSES } from './persona'
import { THEMES, themeCssVars, themeFromAccent, themeFromPersonaId } from './theme'

describe('nine persona themes', () => {
  const ids = Object.keys(PERSONAS)

  it('gives every persona its own accent, base tone and palette', () => {
    expect(ids).toHaveLength(9)
    expect(new Set(ids.map((id) => PERSONAS[id].accent.toLowerCase())).size).toBe(9)
    expect(new Set(Object.values(THEMES).map((theme) => theme.accent)).size).toBe(9)
    expect(new Set(Object.values(THEMES).map((theme) => theme.ink)).size).toBe(9)
    expect(new Set(Object.values(THEMES).map((theme) => theme.glowRgb)).size).toBe(9)

    for (const id of ids) {
      const palette = themeFromAccent(PERSONAS[id].accent)
      expect(palette.id).toBe(id)
      expect(themeFromPersonaId(id)).toBe(palette)
      expect(palette.heat).toHaveLength(5)
      expect(palette.ink).toMatch(/^#[0-9a-f]{6}$/)
      expect(palette.accent).toBe(PERSONAS[id].accent)
    }
  })

  it('exposes CSS variables for the story and final page', () => {
    const vars = themeCssVars(themeFromAccent('#ffd36b'))
    expect(vars['--accent']).toBe('#ffd36b')
    expect(vars['--lime']).toBe('#ffd36b')
    expect(vars['--theme-ink']).toBe('#0a0f26')
    expect(vars['--theme-heat-4']).toBe('#ffd36b')
    expect(vars['--theme-glow-rgb']).toBe('255, 186, 96')
    expect(vars['--ink']).toBe('#0a0f26')
  })

  it('falls back to the explorer base for an unknown accent', () => {
    const palette = themeFromAccent('#123456')
    expect(palette.id).toBe('custom')
    expect(palette.accent).toBe('#123456')
    expect(palette.accentRgb).toBe('18, 52, 86')
    expect(palette.ink).toBe(THEMES.explorer.ink)
    expect(themeFromAccent('not-a-colour')).toBe(THEMES.explorer)
  })
})

describe('persona verses', () => {
  it('gives each of the nine personas a short original verse', () => {
    for (const id of Object.keys(PERSONAS)) {
      const verse = PERSONA_VERSES[id]
      expect(verse, `missing verse for ${id}`).toBeTruthy()
      expect(verse.lines.length).toBeGreaterThanOrEqual(3)
      expect(verse.lines.length).toBeLessThanOrEqual(5)
      for (const line of verse.lines) {
        expect(line.trim().length).toBeGreaterThanOrEqual(6)
        expect(line.trim().length).toBeLessThanOrEqual(18)
      }
    }
  })
})
