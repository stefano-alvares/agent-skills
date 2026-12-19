# Batch file skeleton (docs/crew/<yyyy-mm-dd>-<slug>.md)

One file per batch. `ship-spec` writes the top half, `plan-forge` the bottom half. Studio website batches
also log each checkpoint he confirms under Decided (`premium-site-standard`). Keep it current while the
work runs; re-read it on every resume.

**Status block (D2, 11 Dec 2026).** Every batch file starts with the block below, before the title. His
Home screen and the 08:00 "Today plan" agent read it; nothing else says where the work stands.
- `status`: planning | building | evaluating | waiting | paused | shipped | dropped.
- `waiting_on`: stefano | client | partner | none (who must act next for the work to move).
- `next`: the next step as an instruction, at most 100 characters. When it waits on him, an imperative to
  him ("Review the second preview"), never "his review of…".
- `updated`: when the block last changed, with the zone (`2026-12-11T09:40+05:30`).
- Change the block whenever one of these changes, in the same edit as the Log line. A block untouched for 3
  days shows as stale in his morning plan.
- Progress is the Definition of shipped table: one `State` column, every cell starting with PASS or FAIL.
  Home counts the last such table. A FAIL turns PASS only with evidence in the row.
- Check: `node ~/.agents/tools/kit/batch-status.mjs <repo>` (PASS per valid block; FAIL for a broken block
  or a new batch file with no block).

```
---
status: planning
waiting_on: none
next: <the next step, as an instruction>
updated: <yyyy-mm-ddThh:mm+05:30>
---
# <batch title>

## His words (verbatim)
> <his message, typos included>
1. <ask 1>  2. <ask 2>  ...

## Ship spec
Mission: <who gets what value, one line>
Definition of shipped:
| # | Line | Check | State |
|---|------|-------|-------|
| 1 | <what he clicks or runs> -> <expected result> | <command or what to look at> | FAIL |
Ask ledger:
| # | Ask | Bucket | Owner | Gate | Done-check |
Out of scope: <what and when it would be added>
Needs your call: <decision, recommendation first>

## Decided
- <date> <decision> (his words when he gave them)

## Defaults (he can override any)

## Plan  (plan-forge, mode: quick | light | standard | high-risk)
Weakest point: <the assumption that, if false, breaks the sequence>
<steps with FILES / CHANGE / PROOF / RISK, or chunks by file>

## Log
- <date> <locked decision, failed approach and why, deviation and why>

## Done already
- <what changed> -- check: <command and result> -- backup: <path, size, cleared when>

## Next session  (when he pauses the batch)
1. <step, in the order to do it; mark the ones that wait on his call>
```

When he pauses ("continue in the morning"): put his reply verbatim under Decided with what each answer
changes (a dropped task, a replaced Definition-of-shipped line), turn every open item into a numbered
Next-session step, and list each backup kept until he has checked the work.
