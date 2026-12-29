/**
 * v0.8.0 · Nine personas, nine colour themes.
 *
 * Each persona owns an accent colour plus a dark base tone derived from the
 * same mood: the report, its heatmap and the exported poster all pull their
 * CSS variables (or canvas colours) from this palette. The base stays dark
 * and editorial — only its hue, glow and accent follow the persona.
 */
export interface ThemePalette {
  id: string
  accent: string
  /** "r, g, b" */
  accentRgb: string
  ink: string
  /** "r, g, b" for the deep base */
  inkRgb: string
  ink2: string
  ink3: string
  /** "r, g, b" for radial glows */
  glowRgb: string
  /** translucent accent fills, usable directly in CSS / canvas */
  soft: string
  deep: string
  /** heatmap ramp: empty, low, mid, high, peak */
  heat: [string, string, string, string, string]
}

export const THEMES: Record<string, ThemePalette> = {
  'night-owl': {
    id: 'night-owl',
    accent: '#ffd36b',
    accentRgb: '255, 211, 107',
    ink: '#0a0f26',
    inkRgb: '10, 15, 38',
    ink2: '#121838',
    ink3: '#1b2450',
    glowRgb: '255, 186, 96',
    soft: 'rgba(255, 211, 107, 0.16)',
    deep: 'rgba(255, 211, 107, 0.36)',
    heat: ['rgba(255, 255, 255, 0.065)', '#3b2d10', '#8a6a1f', '#e0ad45', '#ffd36b'],
  },
  'code-alchemist': {
    id: 'code-alchemist',
    accent: '#5ff0d0',
    accentRgb: '95, 240, 208',
    ink: '#04161a',
    inkRgb: '4, 22, 26',
    ink2: '#0a2428',
    ink3: '#103238',
    glowRgb: '70, 230, 196',
    soft: 'rgba(95, 240, 208, 0.15)',
    deep: 'rgba(95, 240, 208, 0.34)',
    heat: ['rgba(255, 255, 255, 0.065)', '#0c3b3a', '#176b63', '#34b39f', '#5ff0d0'],
  },
  'deep-talker': {
    id: 'deep-talker',
    accent: '#ff977e',
    accentRgb: '255, 151, 126',
    ink: '#1a0f16',
    inkRgb: '26, 15, 22',
    ink2: '#271722',
    ink3: '#38212f',
    glowRgb: '255, 138, 112',
    soft: 'rgba(255, 151, 126, 0.16)',
    deep: 'rgba(255, 151, 126, 0.36)',
    heat: ['rgba(255, 255, 255, 0.065)', '#4a201d', '#8a3c31', '#d66a53', '#ff977e'],
  },
  'curious-detective': {
    id: 'curious-detective',
    accent: '#d8ff63',
    accentRgb: '216, 255, 99',
    ink: '#0a140e',
    inkRgb: '10, 20, 14',
    ink2: '#122116',
    ink3: '#1a2f20',
    glowRgb: '196, 255, 84',
    soft: 'rgba(216, 255, 99, 0.14)',
    deep: 'rgba(216, 255, 99, 0.34)',
    heat: ['rgba(255, 255, 255, 0.065)', '#2c3d12', '#526b1e', '#8fae32', '#d8ff63'],
  },
  'efficiency-pilot': {
    id: 'efficiency-pilot',
    accent: '#ffa24a',
    accentRgb: '255, 162, 74',
    ink: '#171008',
    inkRgb: '23, 16, 8',
    ink2: '#24190d',
    ink3: '#332413',
    glowRgb: '255, 150, 66',
    soft: 'rgba(255, 162, 74, 0.16)',
    deep: 'rgba(255, 162, 74, 0.36)',
    heat: ['rgba(255, 255, 255, 0.065)', '#422710', '#7c4518', '#c76c20', '#ffa24a'],
  },
  'word-weaver': {
    id: 'word-weaver',
    accent: '#c6a8ff',
    accentRgb: '198, 168, 255',
    ink: '#110d24',
    inkRgb: '17, 13, 36',
    ink2: '#1b1536',
    ink3: '#271f4c',
    glowRgb: '178, 150, 255',
    soft: 'rgba(198, 168, 255, 0.16)',
    deep: 'rgba(198, 168, 255, 0.36)',
    heat: ['rgba(255, 255, 255, 0.065)', '#2c2350', '#51428f', '#8a72d6', '#c6a8ff'],
  },
  'steady-builder': {
    id: 'steady-builder',
    accent: '#86e08f',
    accentRgb: '134, 224, 143',
    ink: '#07150e',
    inkRgb: '7, 21, 14',
    ink2: '#0d2418',
    ink3: '#153424',
    glowRgb: '118, 220, 132',
    soft: 'rgba(134, 224, 143, 0.15)',
    deep: 'rgba(134, 224, 143, 0.34)',
    heat: ['rgba(255, 255, 255, 0.065)', '#1c3d24', '#33703c', '#5ca865', '#86e08f'],
  },
  'cyber-confidant': {
    id: 'cyber-confidant',
    accent: '#ff8fd6',
    accentRgb: '255, 143, 214',
    ink: '#170a1c',
    inkRgb: '23, 10, 28',
    ink2: '#250f2c',
    ink3: '#35173f',
    glowRgb: '255, 128, 210',
    soft: 'rgba(255, 143, 214, 0.16)',
    deep: 'rgba(255, 143, 214, 0.36)',
    heat: ['rgba(255, 255, 255, 0.065)', '#441642', '#83286f', '#c74fa4', '#ff8fd6'],
  },
  explorer: {
    id: 'explorer',
    accent: '#7cc4ff',
    accentRgb: '124, 196, 255',
    ink: '#061226',
    inkRgb: '6, 18, 38',
    ink2: '#0c1d3a',
    ink3: '#132b52',
    glowRgb: '96, 176, 255',
    soft: 'rgba(124, 196, 255, 0.16)',
    deep: 'rgba(124, 196, 255, 0.36)',
    heat: ['rgba(255, 255, 255, 0.065)', '#12325a', '#1e5696', '#3d86d6', '#7cc4ff'],
  },
}

const BY_ACCENT = new Map<string, ThemePalette>(
  Object.values(THEMES).map((theme) => [theme.accent.toLowerCase(), theme]),
)

function parseHexRgb(hex: string): [number, number, number] | null {
  const value = hex.trim().replace('#', '').toLowerCase()
  if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/.test(value)) return null
  const full = value.length === 3 ? value.split('').map((char) => char + char).join('') : value
  const parsed = Number.parseInt(full, 16)
  return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255]
}

/**
 * Palette for an accent colour. The nine persona accents map to their own
 * theme; an unknown accent (for previews / tests) keeps that accent on the
 * explorer base so it still produces a valid, readable palette.
 */
export function themeFromAccent(accent: string): ThemePalette {
  const normalized = accent.trim().toLowerCase()
  const found = BY_ACCENT.get(normalized)
  if (found) return found
  const rgb = parseHexRgb(normalized)
  if (!rgb) return THEMES.explorer
  const accentRgb = rgb.join(', ')
  return {
    ...THEMES.explorer,
    id: 'custom',
    accent: normalized,
    accentRgb,
    soft: `rgba(${accentRgb}, 0.16)`,
    deep: `rgba(${accentRgb}, 0.36)`,
  }
}

export function themeFromPersonaId(personaId: string): ThemePalette {
  return THEMES[personaId] ?? THEMES.explorer
}

/** CSS custom properties injected on the story shell / final page. */
export function themeCssVars(palette: ThemePalette): Record<string, string> {
  return {
    '--accent': palette.accent,
    '--accent-rgb': palette.accentRgb,
    '--lime': palette.accent,
    '--ink': palette.ink,
    '--ink-rgb': palette.inkRgb,
    '--ink-2': palette.ink2,
    '--ink-3': palette.ink3,
    '--theme-ink': palette.ink,
    '--theme-ink-2': palette.ink2,
    '--theme-ink-3': palette.ink3,
    '--theme-ink-rgb': palette.inkRgb,
    '--theme-glow-rgb': palette.glowRgb,
    '--theme-soft': palette.soft,
    '--theme-deep': palette.deep,
    '--theme-heat-0': palette.heat[0],
    '--theme-heat-1': palette.heat[1],
    '--theme-heat-2': palette.heat[2],
    '--theme-heat-3': palette.heat[3],
    '--theme-heat-4': palette.heat[4],
  }
}
