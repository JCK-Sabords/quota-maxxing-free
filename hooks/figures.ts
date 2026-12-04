// What the band shows, worked out from the engine's readings. Nothing here calls the engine.
import type { SessionUsage } from 'claude-code'

import type { Figures, Limit, Pace } from '../types'

const WEEK_MS = 7 * 24 * 3600 * 1000
const FIVE_HOURS_MS = 5 * 3600 * 1000

// Pace = time elapsed minus consumed, in points. Positive: budget left; negative: burning too fast.
function paceOf(points: number): Pace {
  if (points < -30) return '↘↘'
  if (points < -5) return '↘'
  if (points <= 10) return '→'
  if (points <= 30) return '↗'
  return '↗↗'
}

// One unit only, the biggest that fits: 6d, 13h, 45m.
function countdown(ms: number, day: string) {
  const minutes = Math.max(0, Math.floor(ms / 60_000))
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}${day}`
}

// The same windows as the Plan usage limits panel.
function limitOf(usage: SessionUsage, kind: string, windowMs: number, now: number, day: string): Limit | undefined {
  const limit = usage.rateLimits.find(item => item.kind === kind)
  if (!limit) return undefined
  if (!limit.resetsAt) return { percent: limit.percentUsed }
  const resetsAt = Date.parse(limit.resetsAt)
  const elapsed = (now - (resetsAt - windowMs)) / windowMs
  return {
    percent: limit.percentUsed,
    pace: paceOf(elapsed * 100 - limit.percentUsed),
    resetsIn: countdown(resetsAt - now, day),
  }
}

export function figuresOf(usage: SessionUsage, now: number, day: string): Figures {
  const { tokens, window, percent } = usage.context
  const cost = usage.cost?.usd ?? 0
  return {
    cost: `$${cost < 10 ? cost.toFixed(2) : cost.toFixed(1)}`,
    context: percent ?? (tokens !== undefined && window > 0 ? (tokens / window) * 100 : undefined),
    fiveHour: limitOf(usage, 'five_hour', FIVE_HOURS_MS, now, day),
    week: limitOf(usage, 'seven_day', WEEK_MS, now, day),
  }
}
