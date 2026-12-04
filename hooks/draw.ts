// Colors and drawings of the band: SVG for the desktop app, block characters for the terminal.
import type { Pace } from '../types'

const GREEN = '#57ab5a'
const YELLOW = '#d4a72c'
const ORANGE = '#ff8700'
const RED = '#e5534b'
const TRACK = '#8b8b8b'
export const BLUE = '#539bf5'
export const GOLD = '#d4af37'

export const PACE_COLORS: Record<Pace, string> = { '↘↘': RED, '↘': RED, '→': YELLOW, '↗': GREEN, '↗↗': GREEN }

export function fillColor(percent: number) {
  if (percent < 50) return GREEN
  if (percent < 75) return YELLOW
  if (percent < 90) return ORANGE
  return RED
}

// How much of a gauge `full` wide a percentage fills.
const widthOf = (percent: number, full: number) => Math.max(0, Math.min(full, (percent / 100) * full))

const svg = (width: number, height: number, body: string, attributes = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"${attributes}>${body}</svg>`

const rect = (width: number, height: number, radius: number, fill: string, attributes = '') =>
  `<rect width="${width}" height="${height}" rx="${radius}" fill="${fill}"${attributes}/>`

const FAINT = ' fill-opacity="0.25"'

// The context gauge, short and thin. (A 1-pixel SVG does not draw in the desktop app.)
export const CONTEXT_BAR = { width: 22, height: 3 }

export function contextBarSvg(percent: number) {
  const { width, height } = CONTEXT_BAR
  const filled = Math.round(widthOf(percent, width))
  return svg(width, height, rect(width, height, height / 2, TRACK, FAINT) + rect(filled, height, height / 2, BLUE))
}

// The 5h and Week gauges are larger than the context one.
export const LIMIT_BAR = { width: 48, height: 6 }

export function limitBarSvg(percent: number) {
  const { width, height } = LIMIT_BAR
  const bar = (length: number, fill: string, attributes?: string) => {
    const rounded = Math.round(length * 10) / 10
    return rect(rounded, height, Math.min(height, rounded) / 2, fill, attributes)
  }
  return svg(width, height, bar(width, TRACK, FAINT) + bar(widthOf(percent, width), fillColor(percent)))
}

// Pace arrows are drawn, one per character, so the app never swaps in an emoji.
const ARROW_PATHS: Record<string, string> = {
  '↗': 'M2 8L8 2M3.5 2H8V6.5',
  '↘': 'M2 2L8 8M3.5 8H8V3.5',
  '→': 'M1 5H9M5.5 1.5L9 5L5.5 8.5',
}
const ARROW_SIZE = 10

export const paceSize = (pace: Pace) => ({ width: ARROW_SIZE * pace.length, height: ARROW_SIZE })

export function paceSvg(pace: Pace) {
  const paths = [...pace]
    .map((arrow, index) => `<path transform="translate(${index * ARROW_SIZE} 0)" d="${ARROW_PATHS[arrow]}"/>`)
    .join('')
  const { width, height } = paceSize(pace)
  return svg(width, height, paths, ` fill="none" stroke="${PACE_COLORS[pace]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"`)
}

// The terminal gauge, five cells.
export function barText(percent: number) {
  const filled = Math.round(widthOf(percent, 5))
  return `${'█'.repeat(filled)}${'░'.repeat(5 - filled)}`
}
