import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren, RenderElement } from 'claude-code'

import type { Limit, Pace } from '../types'
import { BLUE, CONTEXT_BAR, GOLD, LIMIT_BAR, PACE_COLORS, barText, contextBarSvg, fillColor, limitBarSvg, paceSize, paceSvg } from './draw'
import { figuresOf } from './figures'
import { TEXT } from './text'
import type { Lang, Part, Strings } from './text'

// Requests that arrive together (a turn ends, a limit moves) wait this long and make one refresh.
const SETTLE_MS = 500

const TINTS = { blue: BLUE, gold: GOLD }

const figuresAtom = atom({ plugin: 'quota-maxxing-free', key: 'figures' } as const, null)
const helpAtom = atom({ plugin: 'quota-maxxing-free', key: 'isHelpOpen' } as const, false)

// The manifest's userConfig fields; the engine fills in their defaults.
type Options = {
  language: Lang
  showSession: boolean
  showFiveHour: boolean
  showWeek: boolean
  showBars: boolean
  showPace: boolean
  showReset: boolean
  sessionLabel: string
  fiveHourLabel: string
  weekLabel: string
  refreshSeconds: number
}

let text: Strings = TEXT.en
let isDue = false

// One limit block of the band.
type Row = { key: string; window: 'fiveHour' | 'week'; label: string; limit: Limit }

// A state write redraws the band: only what changed is written.
const isSame = (held: unknown, next: unknown) => JSON.stringify(held) === JSON.stringify(next)

async function refresh($: EngineInterface) {
  try {
    const [usage, now] = await Promise.all([$.session.usage(), $.clock.now()])
    const figures = figuresOf(usage, now, text.day)
    if (!isSame(await read($, figuresAtom), figures)) await update($, figuresAtom, () => figures)
  } catch {
    // keep the last band
  }
}

// A refresh soon, one for all the requests made until it runs.
function schedule($: EngineInterface) {
  if (isDue) return
  isDue = true
  $.clock.after(SETTLE_MS, () => {
    isDue = false
    void refresh($)
  })
}

async function toggleHelp($: EngineInterface) {
  await update($, helpAtom, isOpen => !isOpen)
}

export const register: Register = (on, rawOptions) => {
  const options = rawOptions as unknown as Options
  text = TEXT[options.language] ?? TEXT.en

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    schedule($)
    $.clock.every(Math.max(5, options.refreshSeconds) * 1000, () => schedule($))
    return started
  })

  // A rate limit moved or a turn ended: the main turn raises both events, a subagent's the second.
  on('session.measure', async ($, e, next) => {
    const measured = await next(e)
    schedule($)
    return measured
  })

  on('turn.complete', async ($, e, next) => {
    const completed = await next(e)
    schedule($)
    return completed
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const [figures, isHelpOpen] = await Promise.all([read($, figuresAtom), read($, helpAtom)])
    if (e.props.hasSurvey || figures === null) return next(e)

    const limits = [
      { key: 'five-hour', window: 'fiveHour', label: options.fiveHourLabel, limit: options.showFiveHour ? figures.fiveHour : undefined },
      { key: 'week', window: 'week', label: options.weekLabel, limit: options.showWeek ? figures.week : undefined },
    ].filter((item): item is Row => item.limit !== undefined)

    const { Box, Text, Button } = $.ui.resolve(e)
    // At the right end of the band: opens and closes the explanations above it.
    const helpButton = <Button key="help" label="⋮" plain dimColor={!isHelpOpen} onPress={() => toggleHelp($)} />
    // The blocks from the left, the button against the right edge.
    const asBand = (blocks: RenderChildren) => (
      <Box flexDirection="row" width="100%" justifyContent="space-between" alignItems="center">
        <Box flexDirection="row" gap={2} alignItems="center">
          {blocks}
        </Box>
        {helpButton}
      </Box>
    )
    // A run of explanation: dim words around the figures, each as the band shows it.
    const say = (parts: Part[]) => (
      <Text size="caption">
        {parts.map(part =>
          typeof part === 'string' ? (
            <Text dimColor>{part}</Text>
          ) : (
            <Text weight="medium" {...(part.color && { color: TINTS[part.color] })}>
              {part.words}
            </Text>
          ),
        )}
      </Text>
    )
    // The band alone, or with what it shows said in words above it: one line per block. The band
    // stays last, so it does not move and the ⋮ is still under the pointer to close.
    const withHelp = (band: RenderElement, arrow: (pace: Pace) => RenderElement): RenderElement => {
      if (!isHelpOpen) return band
      const hasArrow = options.showPace && limits.some(({ limit }) => limit.pace !== undefined)
      const context = figures.context === undefined ? undefined : Math.round(figures.context)
      return (
        <Box flexDirection="column" width="100%">
          {options.showSession && <Box key="help-session">{say(text.help.session(options.sessionLabel, context, figures.cost))}</Box>}
          {limits.map(({ key, window, label, limit }) => {
            const percent = Math.round(limit.percent)
            const pace = options.showPace ? limit.pace : undefined
            // No gap between wrapped rows: it showed as a hole in the sentence.
            return (
              <Box key={`help-${key}`} flexDirection="row" alignItems="center" columnGap={1} flexWrap="wrap">
                {say(text.help.limit(label, window, percent, options.showReset ? limit.resetsIn : undefined))}
                {pace !== undefined && arrow(pace)}
                {pace !== undefined && say([text.help.paces[pace]])}
              </Box>
            )
          })}
          {hasArrow && <Box key="help-notes">{say([text.help.paceNote])}</Box>}
          {band}
        </Box>
      )
    }

    if (e.surface === 'terminal') {
      const blocks = [
        options.showSession && (
          <Text key="session">
            <Text dimColor>{options.sessionLabel} </Text>
            {figures.context !== undefined && <Text color={BLUE}>{options.showBars ? `${barText(figures.context)} ` : ''}{Math.round(figures.context)}% </Text>}
            <Text bold color={GOLD}>{figures.cost}</Text>
          </Text>
        ),
        limits.map(({ key, label, limit }) => (
          <Text key={key}>
            <Text dimColor>{label} </Text>
            {options.showBars && <Text color={fillColor(limit.percent)}>{barText(limit.percent)} </Text>}
            <Text bold>{Math.round(limit.percent)}%</Text>
            {options.showPace && limit.pace !== undefined && <Text color={PACE_COLORS[limit.pace]}> {limit.pace}</Text>}
            {options.showReset && limit.resetsIn !== undefined && <Text dimColor> {limit.resetsIn}</Text>}
          </Text>
        )),
      ]
      return withHelp(asBand(blocks), pace => <Text color={PACE_COLORS[pace]}>{pace}</Text>)
    }

    // Desktop: one thin line, caption size, no borders, blocks split by a dim vertical bar.
    const { Svg } = $.ui.resolve(e)
    const arrow = (pace: Pace) => <Svg source={paceSvg(pace)} alt={`${text.pace} ${pace}`} {...paceSize(pace)} />
    const separator = (key: string) => (
      <Box key={key}>
        <Text size="caption" dimColor>│</Text>
      </Box>
    )
    const blocks: RenderChildren[] = []
    if (options.showSession) {
      blocks.push(
        <Box key="session" flexDirection="row" alignItems="center" gap={1}>
          <Text size="caption" dimColor>{options.sessionLabel}</Text>
          {figures.context !== undefined && options.showBars && (
            <Svg source={contextBarSvg(figures.context)} alt={`${text.context} ${Math.round(figures.context)}%`} {...CONTEXT_BAR} />
          )}
          {figures.context !== undefined && <Text size="caption" color={BLUE} tabular>{Math.round(figures.context)}%</Text>}
          <Text size="caption" weight="medium" color={GOLD} tabular>{figures.cost}</Text>
        </Box>,
      )
    }
    for (const { key, label, limit } of limits) {
      if (blocks.length > 0) blocks.push(separator(`dot-${key}`))
      blocks.push(
        <Box key={key} flexDirection="row" alignItems="center" gap={1}>
          <Text size="caption" dimColor>{label}</Text>
          {options.showBars && <Svg source={limitBarSvg(limit.percent)} alt={`${label} ${Math.round(limit.percent)}%`} {...LIMIT_BAR} />}
          <Text size="caption" weight="medium" tabular>{Math.round(limit.percent)}%</Text>
          {options.showPace && limit.pace !== undefined && arrow(limit.pace)}
          {options.showReset && limit.resetsIn !== undefined && <Text size="caption" dimColor>{limit.resetsIn}</Text>}
        </Box>,
      )
    }
    return withHelp(asBand(blocks), arrow)
  })
}
