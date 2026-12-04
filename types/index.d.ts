export type Pace = '↘↘' | '↘' | '→' | '↗' | '↗↗'

// One rate-limit window as the band shows it.
export type Limit = { percent: number; pace?: Pace; resetsIn?: string }

export type Figures = { cost: string; context?: number; fiveHour?: Limit; week?: Limit }

declare module 'claude-code' {
  interface PluginState {
    'quota-maxxing-free': { figures: Figures | null; isHelpOpen: boolean }
  }
}
