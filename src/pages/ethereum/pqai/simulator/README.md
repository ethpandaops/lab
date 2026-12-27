# How the Orbit simulator works

The page answers one question: when PQ-Orbit forks, who holds the core, the 7,168 largest validators whose votes count? Nobody knows who will merge their validators, so it runs the answer 1,000 times with different choices and shows them all.

## A run, step by step

1. **Start from the latest full day.** Validators of 512 ETH or more are listed one by one, and the rest are counted by withdrawal address and by who is behind them. Exiting validators are left out, since they can't enter the first core. Merges already in the queue count as done, because the fork applies the whole queue at once.
2. **Move stake to the fork date.**
   - Pending deposits land where they were sent. Later ones arrive at the pace of the last 90 days, as more of the validators stakers already run, with a measured share in large ones. The chain lets in 57,600 ETH a day at most.
   - Exits run halfway between last month's pace and last year's, because bursts fade. Each day they take the same share of everyone's remaining stake, smallest validators first.
   - Stakers merge their 32 ETH validators the way stakers in the same position did in the past. The past is cut into four-week stretches. A run draws one stretch at a time and gives each staker what one in its position did in it. The positions are: merging now, stopped, not started while others in its organisation are at it, and not started.
   - Each run has its own pace of deposits, exits and merging. Nine in ten runs stay as close to what we expect as nine in ten past forecasts came. Merging moves a holder's ETH between its own validators, and nothing else but deposits and exits changes how much there is.
3. **Fork.**
   - Some stakers merge again, now up to 8,192 ETH, which isn't final. This is the setting in the control bar, a guess, and it moves the answer most. By default a random half of the 20 largest do, and half of all other addresses. A merged validator is as full as its holder makes them today.
   - The largest merge across withdrawal addresses, as the consensus-specs code allows. EIP-8558's text says the addresses must match, which would make the default 8.7M ETH in place of 8.9M. Rocket Pool and ether.fi only merge within an address, because their contracts can't do more, and so does everyone outside the largest.
   - Validators on 0x00 credentials leave, and so do those without a new key. Stakers have from mid-January, when the EF plan aims to open registering, to the fork. How fast they do it is borrowed from how they replaced their 0x00 credentials after Capella in 2023. The large ones that were slow then all staked for clients, so only such companies are slow here.
   - The fork only merges validators with a new key, so nobody merges without registering in time. One of the largest merges the part it registered, and of all other addresses no more merge than register. The share of stake with a new key is the same whether nobody merges or everyone.
4. **Fill the core.** The largest validators take the seats, and the run counts the fewest holders that pass a third, a half and two thirds of its ETH. Reverting finality costs a third of the core's ETH.

Stake with no known owner counts in the totals and never as a holder.

## Where each number comes from

| What                                                                                        | Where                                                                                                                                                              |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Core size, balance limits, activation and exit limits                                       | `src/utils/consensus-spec.ts`, compared with consensus-specs every day (`pnpm check:spec`)                                                                         |
| Validators, queues, merges                                                                  | The daily tables `hooks/useSimulatorData.ts` reads                                                                                                                 |
| What stakers did in past stretches                                                          | `fct_validator_consolidation_uptake_by_entity_daily`: what each could merge on a day, and did in the four weeks after. `utils/history.ts` reads it every two weeks |
| Deposits, exits, the share of new stake in large validators, and how far off forecasts were | `fct_validator_stake_movement_daily`, one row a day                                                                                                                |
| How fast stakers register new keys                                                          | `utils/registration.ts`                                                                                                                                            |
| Fork dates and defaults                                                                     | `orbit/constants.ts` and `utils/scenario.ts`                                                                                                                       |

`utils/history.ts` works out what the past says from the two history tables, `utils/merging.ts` moves stakers' merging along, `utils/simulation.ts` does the rest of a run, and `utils/tables.ts` turns table rows into its input. How far runs stray is worked out in the worker, since it takes making 70 or so past forecasts again.

## How we know it holds up

`pnpm simulator:backtest` rebuilds the validators on past days from their events, runs the simulator from there with only what was known then, and compares it with what happened. It prints how far off it was beside assuming nothing changes, and fails if the model does worse on ETH in the core. Nothing runs it on a schedule. It takes about ten minutes.

`pnpm simulator:check` runs every day. It fails when a table is late, when what stakers merged or did isn't recorded up to the day, when two tables disagree on the same total, over the last month too, or when the default result or an end of its range jumps by more than 10% or it takes another number of owners since the day before.

The backtest uses today's labels for who is behind past validators, so it knows a little more than anyone did then. The history tables keep the labels of the day they were filled, so an older link opens on the same history. Filling them again would move it slightly.

### What it shows

Up to 23 December 2026, over every start since Electra and how far off the average forecast was:

|                 | Days ahead | Starts | Model | Nothing changes | Range held |
| --------------- | ---------- | ------ | ----- | --------------- | ---------- |
| ETH in the core | 56         | 39     | 13.0% | 25.0%           | 89% of 28  |
| ETH in the core | 126        | 34     | 15.5% | 46.5%           | 78% of 23  |
| Validators      | 56         | 39     | 5.5%  | 5.5%            | 100% of 28 |
| Validators      | 126        | 34     | 9.9%  | 8.7%            | 100% of 23 |

- **The model beats assuming nothing changes for ETH in the core, and not for the number of validators.** Since the summer it has forecast too many validators, by 6% at 56 days and 15% at 126, because more of them merged than before.
- The ranges on the page are the middle 90% of runs. That says how far runs differ, not how likely the range is to hold the real number. The backtest sizes each start only on forecasts that were over by then, and the first starts had too few. Of the 102 it could size, the range held 92%, and 77% of the 30 since 24 June 2026.
- ETH in the core is where it misses: 126 days ahead, one of the five starts since then fell inside, though the middle was only 3% off.
- Starts overlap, so these are few independent tests.

Neither the backtest nor the daily check can test step 3, since no such fork has happened yet. The ranges on the page don't cover how wrong the guess about who merges is.

## Links

The address bar holds the settings that differ from the defaults, and Copy link holds all of them and the day of the validators, so a link opens the same scenario later. When the model has changed since, its numbers are different and the page says so. On an older day the model only knows what stakers had done by then, and its ranges are only sized on forecasts that were over by then. Before 15 October 2025 too few were, so runs differ only by who merges and how much. The settings come after the `#`, which browsers don't send to a server. Older links have them before it and still open.

## When something changes

- **The spec check fails.** Read the diff it links. Change the value or the rule here, then move `SPECS_COMMIT`.
- **The input check fails.** The message names the table. When a day is missing by withdrawal address, the page falls back to the last one by itself. When only the core table misses it, the page shows the core of the day before as today's. When what stakers did stops earlier, the page goes on from the last day it has and says which. Without any of it, the page shows no result.
- **A default or a setting's meaning changes.** Raise `LINK_VERSION` in `utils/search.ts` and keep the old defaults for older links, so they still open the scenario they were copied from. Raise it when the model changes too, so the page says the numbers have.
