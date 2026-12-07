import { expect, mock, test } from 'claude-code/testing'

const NOW = Date.parse('2026-10-05T01:00:00Z')
const HOUR = 3600_000
const MINUTE = 60_000

const TRANSCRIPT = `${JSON.stringify({ type: 'assistant', sessionId: 'aaa', requestId: 'req-m1', timestamp: new Date(NOW - HOUR).toISOString(), message: { id: 'm1', model: 'claude-opus-5-5', usage: { input_tokens: 0, output_tokens: 900_000 } } })}\n`

const USAGE = {
  startedAt: NOW - 60_000,
  context: { tokens: 78_000, window: 200_000, percent: 39.4 },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 7, resetsAt: '2026-10-05T03:01:00Z' },
    { kind: 'seven_day', percentUsed: 6, resetsAt: '2026-10-11T09:00:00Z' },
  ],
  cost: { usd: 1.234 },
}

// The engine beneath the mod. `usage` is read at each call, so a test can change it.
// Transcripts sit within reach, and every disk access is counted: this edition must make none.
function engine(on: any, usage: () => unknown = () => USAGE) {
  const calls = { usage: 0, disk: 0 }
  on('fs.write', () => {
    calls.disk += 1
    return { value: undefined }
  })
  on('fs.list', (_: unknown, e: { path?: string }) => {
    calls.disk += 1
    const path = String(e.path).replace(/\\/g, '/')
    if (path.endsWith('/projects')) return { value: [{ name: 'proj', kind: 'dir', size: 0, mtimeMs: 0, isLink: false }] }
    if (!path.endsWith('/proj')) return { value: [] }
    return { value: [{ name: 'aaa.jsonl', kind: 'file', size: TRANSCRIPT.length, mtimeMs: NOW, isLink: false }] }
  })
  on('fs.read', (_: unknown, e: { path: string; offset?: number; length?: number }) => {
    calls.disk += 1
    if (!String(e.path).endsWith('aaa.jsonl')) return { deny: 'ENOENT' }
    const offset = e.offset ?? 0
    return { value: TRANSCRIPT.slice(offset, e.length === undefined ? undefined : offset + e.length) }
  })
  on('session.id', () => ({ value: 'aaa' }))
  on('session.info', () => ({ value: { transcriptPath: '/home/test/.claude/projects/proj/aaa.jsonl' } }))
  on('session.usage', () => {
    calls.usage += 1
    return { value: usage() }
  })
  on('session.measure', () => ({ changed: [] }))
  on('turn.start', (_: unknown, e: { turnId: string }) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('session.start', (_: unknown, e: { cwd: string }) => ({ cwd: e.cwd }))
  on('ui.log', () => ({ value: undefined }))
  return calls
}

const BAND = { plugin: 'quota-maxxing-free', component: 'AbovePrompt', props: { hasSurvey: false, isWorking: false, maxRows: 10 } }
const FRENCH = { options: { language: 'fr' } } as never
const ENGLISH = { options: { language: 'en' } } as never

async function measure($: any, clock: any) {
  await $.session.measure({ context: USAGE.context, rateLimits: [] } as never)
  await clock.advance(1_000)
}

// The text shown by the explanation line with this key.
const line = async (ui: any, key: string) => (await ui.find({ key }))?.text as string | undefined

// Every element of a drawn tree.
const elements = (node: any): any[] =>
  Array.isArray(node) ? node.flatMap(elements) : node && typeof node === 'object' ? [node, ...elements(node.children ?? [])] : []

const isHelpButton = (node: any) => node?.type === 'Button' && node.props?.key === 'help'

for (const surface of ['terminal', 'desktop'] as const) {
  test(`${surface}: context as a whole percent, gold cost, no gear, no pace number`, async ($, on) => {
    const clock = mock.clock(on, { now: NOW })
    engine(on)
    await measure($, clock)
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    expect(await ui.find({ type: 'Text', text: /^S ?$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^(█*░* )?39% ?$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /78k|200k/ })).toBeUndefined()
    expect(JSON.stringify(await ui.find({ type: 'Text', text: /^\$1\.23$/ }))).toContain('#d4af37')
    // No settings gear: the only button opens the explanations.
    expect((await ui.findAll({ type: 'Button' })).map(button => button.text)).toEqual(['⋮'])
    expect(await ui.find({ type: 'Text', text: /[+-]\d+\.\d%/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^7%$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^ ?2h$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Week ?$/ })).toBeDefined()
    await ui.unmount()
  })

  test(`${surface}: no per-session share anywhere, and nothing touches the disk`, async ($, on) => {
    const clock = mock.clock(on, { now: NOW })
    const calls = engine(on)
    await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
    await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never)
    await clock.advance(30 * MINUTE)
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    for (const open of [false, true]) {
      if (open) await ui.press({ key: 'help' })
      const drawn = JSON.stringify(await ui.drawn())
      expect(drawn).not.toContain('#7f77dd')
      expect(drawn).not.toMatch(/you:\d|resp\.|by this session|comes from|viennent de/)
    }
    expect(await line(ui, 'help-week')).toBeDefined()
    expect(await line(ui, 'help-week-share')).toBeUndefined()
    expect(calls.disk).toBe(0)
    await ui.unmount()
  })

  test(`${surface}: the app's own font, never the monospaced one`, async ($, on) => {
    const clock = mock.clock(on, { now: NOW })
    engine(on)
    await measure($, clock)
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    const [band] = await ui.findAll({ type: 'Box' })
    expect(JSON.stringify(band)).not.toContain('"mono"')
    // Figures keep one width, so the band does not shift as they change.
    if (surface === 'desktop') expect(JSON.stringify(band)).toContain('"tabular":true')
    await ui.unmount()
  })

  test(`${surface}: two cells between blocks`, async ($, on) => {
    const clock = mock.clock(on, { now: NOW })
    engine(on)
    await measure($, clock)
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    const [band] = await ui.findAll({ type: 'Box' })
    expect(JSON.stringify(band)).toMatch(/"gap":2\b/)
    expect(JSON.stringify(band)).not.toMatch(/"gap":3\b/)
    await ui.unmount()
  })

  test(`${surface}: the ⋮ button opens the explanations above the band, and closes them`, FRENCH, async ($, on) => {
    const clock = mock.clock(on, { now: NOW })
    engine(on)
    await measure($, clock)
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    expect(await ui.find({ key: 'help-week' })).toBeUndefined()
    await ui.press({ key: 'help' })
    // One line per block, with the figures the band shows right above.
    expect(await line(ui, 'help-session')).toBe('S : cette session. Contexte rempli à 39%, coût au prix de l’API : $1.23.')
    expect(await line(ui, 'help-five-hour')).toContain('5h : limite sur 5 heures, 7% consommés, remise à zéro dans 2h.')
    expect(await line(ui, 'help-five-hour')).toContain('large marge')
    expect(await line(ui, 'help-week')).toContain('Week : limite sur 7 jours, 6% consommés, remise à zéro dans 6j.')
    expect(await line(ui, 'help-week')).toContain('rythme équilibré')
    expect(await line(ui, 'help-notes')).toBe('Flèches : consommation comparée au temps écoulé.')
    // Each limit's line carries the arrow the band shows, drawn on the desktop.
    const week = JSON.stringify(elements(await ui.drawn()).find(node => node.props?.key === 'help-week'))
    expect(week).toContain(surface === 'desktop' ? '"alt":"Rythme →"' : '→')
    expect(week).toContain('#d4a72c')
    await ui.press({ key: 'help' })
    expect(await ui.find({ key: 'help-week' })).toBeUndefined()
    await ui.unmount()
  })

  test(`${surface}: the ⋮ button stays at the right end of the band, open or closed`, async ($, on) => {
    const clock = mock.clock(on, { now: NOW })
    engine(on)
    await measure($, clock)
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    for (const press of [false, true, true]) {
      if (press) await ui.press({ key: 'help' })
      const holders = elements(await ui.drawn()).filter(node => (node.children ?? []).flat(Infinity).some(isHelpButton))
      expect(holders).toHaveLength(1)
      expect(holders[0].props).toMatchObject({ width: '100%', justifyContent: 'space-between' })
      expect(isHelpButton(holders[0].children.flat(Infinity).at(-1))).toBe(true)
    }
    await ui.unmount()
  })

  // The band is anchored above the prompt: what opens must grow upwards, or the ⋮ moves away.
  test(`${surface}: the explanations open above the band, which stays the last line`, async ($, on) => {
    const clock = mock.clock(on, { now: NOW })
    engine(on)
    await measure($, clock)
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    await ui.press({ key: 'help' })
    const root: any = await ui.drawn()
    const last = root.children.flat(Infinity).filter(Boolean).at(-1)
    expect(elements(last).some(isHelpButton)).toBe(true)
    await ui.unmount()
  })

  // A wrapped row with a gap between its lines left a hole in the middle of the explanations.
  test(`${surface}: no explanation line can wrap with a gap between its rows`, async ($, on) => {
    const clock = mock.clock(on, { now: NOW })
    engine(on)
    await measure($, clock)
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    await ui.press({ key: 'help' })
    for (const node of elements(await ui.drawn())) {
      if (node.props?.flexWrap !== 'wrap') continue
      expect(node.props.gap).toBeUndefined()
      expect(node.props.rowGap).toBeUndefined()
    }
    await ui.unmount()
  })
}

test('desktop: the limit gauges are drawn at their width', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on)
  await measure($, clock)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const bars = (await ui.findAll({ type: 'Svg' })).map(item => JSON.stringify(item)).filter(item => /"alt":"(5h|Week) /.test(item))
  expect(bars).toHaveLength(2)
  expect(bars[0]).toContain('"alt":"5h 7%"')
  expect(bars[0]).toContain('"width":48')
  await ui.unmount()
})

// When the refresh a measure asks for runs.
const REFRESHED = NOW + 500

// pace = time elapsed - consumed; half of the week has elapsed here.
const ARROWS: [used: number, arrows: string, color: string][] = [
  [90, '↘↘', '#e5534b'],
  [80, '↘', '#e5534b'],
  [60, '↘', '#e5534b'],
  [55, '→', '#d4a72c'],
  [50, '→', '#d4a72c'],
  [40, '→', '#d4a72c'],
  [30, '↗', '#57ab5a'],
  [20, '↗', '#57ab5a'],
  [10, '↗↗', '#57ab5a'],
]

for (const [used, arrows, color] of ARROWS) {
  test(`pace ${50 - used}: ${arrows} on both limits`, FRENCH, async ($, on) => {
    const clock = mock.clock(on, { now: NOW })
    engine(on, () => ({
      ...USAGE,
      rateLimits: [
        { kind: 'five_hour', percentUsed: used, resetsAt: new Date(REFRESHED + 2.5 * HOUR).toISOString() },
        { kind: 'seven_day', percentUsed: used, resetsAt: new Date(REFRESHED + 84 * HOUR).toISOString() },
      ],
    }))
    await measure($, clock)
    const terminal = await $.ui.mount({ ...BAND, surface: 'terminal' } as never)
    const found = await terminal.findAll({ type: 'Text', text: new RegExp(`^ ${arrows}$`) })
    expect(found).toHaveLength(2)
    expect(JSON.stringify(found)).toContain(color)
    await terminal.unmount()
    const desktop = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
    const drawn = (await desktop.findAll({ type: 'Svg' })).map(item => JSON.stringify(item)).filter(item => item.includes('Rythme '))
    expect(drawn).toHaveLength(2)
    for (const svg of drawn) {
      expect(svg).toContain(`"Rythme ${arrows}"`)
      expect(svg).toContain(color)
    }
    await desktop.unmount()
  })
}

test('the figures refresh every 120 seconds on their own', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const calls = engine(on)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(1_000)
  const first = calls.usage
  expect(first).toBe(1)
  await clock.advance(117_000)
  expect(calls.usage).toBe(first)
  await clock.advance(3_000)
  expect(calls.usage).toBe(first + 1)
})

test('the settings still hide chips and rename labels', { options: { showWeek: false, fiveHourLabel: '5H' } } as never, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on)
  await measure($, clock)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  expect(await ui.find({ type: 'Text', text: /^5H$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Week$/ })).toBeUndefined()
  await ui.unmount()
})

test('the events that end a turn make one refresh', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const calls = engine(on)
  await $.session.measure({ context: USAGE.context, rateLimits: [] } as never)
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never)
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't2', reason: 'answer', agentId: 'sub' } as never)
  await clock.advance(1_000)
  expect(calls.usage).toBe(1)
})

test('a refresh that changes nothing on screen redraws nothing', async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on)
  const writes: unknown[] = []
  on('state.set', (_: unknown, e: unknown, next: any) => {
    writes.push(e)
    return next(e)
  })
  await measure($, clock)
  await clock.advance(1_000)
  const first = writes.length
  expect(first).toBeGreaterThan(0)
  await measure($, clock)
  await clock.advance(1_000)
  expect(writes).toHaveLength(first)
})

test('the explanations follow the figures as they change', FRENCH, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on, () => ({
    ...USAGE,
    rateLimits: [
      { kind: 'five_hour', percentUsed: 85, resetsAt: new Date(REFRESHED + 3.5 * HOUR).toISOString() },
      { kind: 'seven_day', percentUsed: 50, resetsAt: new Date(REFRESHED + 84 * HOUR).toISOString() },
    ],
  }))
  await measure($, clock)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  await ui.press({ key: 'help' })
  expect(await line(ui, 'help-five-hour')).toContain('85% consommés, remise à zéro dans 3h.')
  expect(await line(ui, 'help-five-hour')).toContain('bien trop vite')
  expect(await line(ui, 'help-week')).toContain('50% consommés, remise à zéro dans 3j.')
  await ui.unmount()
})

test('the explanations only cover what the band shows', { options: { language: 'fr', showPace: false, showReset: false, showSession: false } } as never, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on)
  await measure($, clock)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  await ui.press({ key: 'help' })
  expect(await line(ui, 'help-session')).toBeUndefined()
  expect(await line(ui, 'help-week')).toBe('Week : limite sur 7 jours, 6% consommés.')
  expect(await line(ui, 'help-notes')).toBeUndefined()
  expect(JSON.stringify(await ui.drawn())).not.toContain('"alt":"Rythme')
  await ui.unmount()
})

test('in English, the band and its explanations speak English', ENGLISH, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  engine(on)
  await measure($, clock)
  const terminal = await $.ui.mount({ ...BAND, surface: 'terminal' } as never)
  expect(await terminal.find({ type: 'Text', text: /^ ?6d$/ })).toBeDefined()
  await terminal.unmount()
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  const drawn = JSON.stringify(await ui.drawn())
  for (const words of ['"alt":"Context 39%"', '"alt":"Pace ', '"alt":"5h 7%"']) expect(drawn).toContain(words)
  await ui.press({ key: 'help' })
  expect(await line(ui, 'help-session')).toBe('S: this session. Context 39% full, cost at API prices: $1.23.')
  expect(await line(ui, 'help-five-hour')).toContain('5h: 5-hour limit, 7% used, resets in 2h.')
  expect(await line(ui, 'help-five-hour')).toContain('lots of room')
  expect(await line(ui, 'help-week')).toContain('on pace')
  expect(await line(ui, 'help-notes')).toBe('Arrows: usage compared with time elapsed.')
  await ui.unmount()
})
