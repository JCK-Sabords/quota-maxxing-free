# quota-maxxing free

**Your quota, in your face.** A Claude Code mod that puts your 5-hour and weekly limits right above the prompt, before they ambush you mid-bug.

<img src="docs/preview.svg" alt="The quota-maxxing free band: context and cost of the session, 5-hour and weekly limits with pace arrows and countdown, with the explanations opened above it" width="700">

## What you see

| Element | Meaning |
| --- | --- |
| `S`, blue gauge and % | how full this session's context window is |
| gold `$` | this session's estimated cost at API prices |
| `5h` and `Week`, gauge and % | how much of your 5-hour and 7-day limits is used (green under 50, yellow under 75, orange under 90, red beyond) |
| arrows | usage against time elapsed: ↗↗ lots of room, ↗ some room, → on pace, ↘ a bit fast, ↘↘ way too fast |
| `2h`, `3d` | time before the limit resets |
| ⋮ | explains every figure in plain words, with its current value, right above the band. The ⋮ stays put, so a second click closes it |

## Light on your machine

- Refreshes when a turn ends, when a limit moves, and every 2 minutes.
- Reads nothing from your disk, writes nothing, calls no server: it only draws what Claude Code already knows.
- Zero tokens.

## Install

In Claude Code:

```
/plugin install quota-maxxing-free --marketplace JCK-Sabords/quota-maxxing-free
```

French speaker? Run `/plugin configure quota-maxxing-free@quota-maxxing-free` and set `language` to `fr`.

Works in the Claude Code desktop app and the terminal. Tested with Claude Code 2.1.332.

## Settings

`/plugin configure quota-maxxing-free@quota-maxxing-free`

| Option | Default | What it does |
| --- | --- | --- |
| `language` | `en` | `en` or `fr`: explanations, countdown, tooltips |
| `showSession` | `true` | the `S` block |
| `showFiveHour`, `showWeek` | `true` | the limit blocks |
| `showBars`, `showPace`, `showReset` | `true` | gauges, arrows, countdown |
| `sessionLabel`, `fiveHourLabel`, `weekLabel` | `S`, `5h`, `Week` | their names |
| `refreshSeconds` | `120` | how often the band refreshes on its own (5 at least) |

## One release, on purpose

This free edition is a single release: bugs get fixed, features do not get added. Wondering which session ate your quota, and when you will hit the wall? That is the job of [quota-maxxing Pro](https://jck-sabords.github.io/token-maxxing/quota/): click the three dots on its demo band to see it snitch.

Want to know what you cost Anthropic instead? Meet [token-maxxing](https://github.com/JCK-Sabords/token-maxxing).

## Tests

```
claude plugin test .
```

## Credits and license

quota-maxxing free started as a fork of the usage band from Melvyn's [AIBlueprint](https://github.com/Melvynx/aiblueprint) (MIT, see [NOTICE.md](NOTICE.md)). Independent project, not affiliated with AIBlueprint or Anthropic.

Released under the [MIT License](LICENSE).
