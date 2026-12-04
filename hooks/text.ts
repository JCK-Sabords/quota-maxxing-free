// Every word the band writes, per language.
import type { Pace } from '../types'

export type Lang = 'en' | 'fr'

// A run of explanation: plain words, or a figure as the band shows it, in its color.
export type Part = string | { color?: 'blue' | 'gold'; words: string }

export type Strings = {
  // The unit of a countdown in days.
  day: string
  // Tooltips of the desktop drawings.
  context: string
  pace: string
  // The explanations under the band: one line per block, with the figures it shows.
  help: {
    session: (label: string, context: number | undefined, cost: string) => Part[]
    limit: (label: string, window: 'fiveHour' | 'week', percent: number, resetsIn: string | undefined) => Part[]
    // What the limit's own arrow says.
    paces: Record<Pace, string>
    // What the arrows stand for.
    paceNote: string
  }
}

export const TEXT: Record<Lang, Strings> = {
  en: {
    day: 'd',
    context: 'Context',
    pace: 'Pace',
    help: {
      session: (label, context, cost) => [
        `${label}: this session. `,
        ...(context === undefined ? ['Cost at API prices: '] : ['Context ', { color: 'blue' as const, words: `${context}%` }, ' full, cost at API prices: ']),
        { color: 'gold', words: cost },
        '.',
      ],
      limit: (label, window, percent, resetsIn) => [
        `${label}: ${window === 'week' ? '7-day' : '5-hour'} limit, `,
        { words: `${percent}%` },
        resetsIn === undefined ? ' used.' : ` used, resets in ${resetsIn}.`,
      ],
      paces: { '↗↗': 'lots of room', '↗': 'some room', '→': 'on pace', '↘': 'a bit fast', '↘↘': 'way too fast' },
      paceNote: 'Arrows: usage compared with time elapsed.',
    },
  },
  fr: {
    day: 'j',
    context: 'Contexte',
    pace: 'Rythme',
    help: {
      session: (label, context, cost) => [
        `${label} : cette session. `,
        ...(context === undefined ? ['Coût au prix de l’API : '] : ['Contexte rempli à ', { color: 'blue' as const, words: `${context}%` }, ', coût au prix de l’API : ']),
        { color: 'gold', words: cost },
        '.',
      ],
      limit: (label, window, percent, resetsIn) => [
        `${label} : limite sur ${window === 'week' ? '7 jours' : '5 heures'}, `,
        { words: `${percent}%` },
        resetsIn === undefined ? ' consommés.' : ` consommés, remise à zéro dans ${resetsIn}.`,
      ],
      paces: { '↗↗': 'large marge', '↗': 'de la marge', '→': 'rythme équilibré', '↘': 'un peu trop vite', '↘↘': 'bien trop vite' },
      paceNote: 'Flèches : consommation comparée au temps écoulé.',
    },
  },
}
