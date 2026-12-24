# How the Orbit simulator works

The page answers one question: when PQ-Orbit forks, who holds the core, the 7,168 largest validators whose votes count? Nobody knows who will merge their validators, so it runs the answer 1,000 times with different choices and shows them all.

## A run, step by step

1. **Start from the latest full day.** Validators of 512 ETH or more are listed one by one, and the rest are counted by withdrawal address and by who is behind them. Exiting validators are left out, since they can't enter the first core. Merges already in the queue count as done, because the fork applies the whole queue at once.
2. **Move stake to the fork date.**
   - Pending deposits land where they were sent. Later ones arrive at the pace of the last 90 days, as more of the validators stakers already run, with a measured share in large ones. The chain lets in 57,600 ETH a day at most.
   - Exits run halfway between last month's pace and last year's, because bursts fade. They take the same share of everyone's stake, smallest validators first.
   - Each run then strays from this by a random amount, with more or fewer small validators and, apart from that, more or fewer large ones. The amount grows with the square root of the time to the fork. The middle run stays about where it was.
   - Stakers merge their 32 ETH validators the way stakers in the same position did in the past. The past is cut into four-week stretches. A run draws one stretch at a time and gives each staker what one in its position did in it. The positions are: merging now, stopped, not started while others in its organisation are at it, and not started.
3. **Fork.** Some stakers merge again, now up to 8,192 ETH. This is the setting in the control bar, a guess, and it moves the answer most. By default a random half of the 20 largest do, and half of all other addresses. A merged validator is as full as its holder makes them today. 0x00 validators leave, and so do validators whose staker didn't register a new key in time. Nobody has registered one yet, so that speed is borrowed from how stakers replaced their 0x00 credentials after Capella in 2023.
4. **Fill the core.** The largest validators take the seats, and the run counts the fewest holders that pass a third, a half and two thirds of its ETH. Reverting finality costs a third of the core's ETH.

Stake with no known owner counts in the totals and never as a holder.

## Where each number comes from

| What                                                                               | Where                                                                                      |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Core size, balance limits, activation and exit limits                              | `src/utils/consensus-spec.ts`, compared with consensus-specs every day (`pnpm check:spec`) |
| Validators, queues, deposits, exits, merges                                        | The daily tables `hooks/useSimulatorData.ts` reads                                         |
| What stakers did in past stretches, and the share of new stake in large validators | `data/measured.json`, written by the backtest every month                                  |
| How fast stakers register new keys                                                 | `utils/registration.ts`                                                                    |
| Fork dates and defaults                                                            | `orbit/constants.ts` and `utils/scenario.ts`                                               |

`utils/merging.ts` moves stakers' merging along, `utils/simulation.ts` does the rest of a run, and `utils/tables.ts` turns table rows into its input.

## How we know it holds up

`pnpm simulator:backtest` rebuilds the validators on past days from their events, runs the simulator from there with only what was known then, and compares it with what happened. It runs every month, prints the average error beside that of assuming nothing changes, fails if the model does worse on ETH in the core, and proposes a fresh `data/measured.json`.

`pnpm simulator:check` runs every day. It fails when a table is late, when two tables disagree on the same total, or when the default result jumps by more than 10% in a day.

The backtest uses today's labels for who is behind past validators, so it knows a little more than anyone did then. `data/measured.json` keeps what it measured before and only gets new entries, so an older link opens on the same history. Empty its lists to measure everything again.

### What the ranges mean

The ranges on the page are the middle 90% of runs. **That says how far runs differ, not how likely the range is to hold the real number.** The backtest prints how often they held it, for several amounts of straying:

- Sized only on forecasts that were already over, the range held what came next 30% of the time in the second half of 2026. More validators merged then than the months before suggested.
- The amount in use (`SPREAD` in `utils/scenario.ts`) is wider because of that. Over the last year it held the real number 95% of the time, and 87% in the second half, but it was picked knowing those days.

Neither the backtest nor the daily check can test step 3, since no such fork has happened yet. The ranges on the page don't cover how wrong the guess about who merges is.

## Links

The address bar holds the settings that differ from the defaults, and Copy link holds all of them and the day of the validators, so a link opens the same scenario later. On an older day the model only knows what stakers had done by then. They come after the `#`, which browsers don't send to a server. Older links have them before it and still open.

## When something changes

- **The spec check fails.** Read the diff it links. Change the value or the rule here, then move `SPECS_COMMIT`.
- **The input check fails.** The message names the table. When a day is missing by withdrawal address, the page falls back to the last one by itself. When only the core table misses it, the page shows the core of the day before as today's.
- **The backtest's ranges hold less often.** Look at its second table, and widen `SPREAD` if stakers have become harder to predict.
- **A default or a setting's meaning changes.** Raise `LINK_VERSION` in `utils/search.ts` and keep the old defaults for older links, so they still open the scenario they were copied from.
