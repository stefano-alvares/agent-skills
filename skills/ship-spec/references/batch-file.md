# Batch file skeleton (docs/crew/<yyyy-mm-dd>-<slug>.md)

One file per batch. `ship-spec` writes the top half, `plan-forge` the bottom half. Studio website batches
also log each checkpoint he confirms under Decided (`premium-site-standard`). Keep it current while the
work runs; re-read it on every resume.

```
# <batch title>

## His words (verbatim)
> <his message, typos included>
1. <ask 1>  2. <ask 2>  ...

## Ship spec
Mission: <who gets what value, one line>
Definition of shipped:
- <what he clicks or runs> -> <expected result>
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
