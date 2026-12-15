# Ockham

[Español](README.es.md) · [Install](#install) · [Project scope](#project-scope) · [Benchmark](#the-benchmark) · [Invokard](https://invokard.com/tools/ockham)

**Fix the second copy of the bug, too.** A rounding fix in a price label does little good if the checkout still uses the old calculation. Ockham points Claude Code and Codex to the other file and line while the agent edits. It can also flag a new helper that looks like one the project already exports.

**0.3.0** · JavaScript and TypeScript · MIT · Node.js 20+ · No runtime packages

**New in 0.3.0.** End checks can now spot an outdated rule even when the code around it differs, and recognise six kinds of inline logic that may belong in a shared helper. On the [same reference cases](docs/checks-0.3.md), detection rose from 15/28 to 28/28. The four checks in that comparison flagged 0/44 correct solutions. These cases guided the changes. Test reminders are scored separately.

Open a folder with several checkouts? The local index now keeps them separate. See [what is excluded](#project-scope), or run [the local diagnostic](#inspect-your-settings) before enabling hooks.

![One ticket given to a coding agent without Ockham and with it](docs/demo/points.svg)

*One ticket of the benchmark, without Ockham and with it. Nothing in the picture is staged: it is drawn from two recorded sessions ([docs/demo](docs/demo)), and a test fails if it stops matching them. They are typical ones: in the benchmark, with no tool the second copy of this bug was fixed in no session of five, and with Ockham's note in fifteen of fifteen.*

## Install

With Node.js 20 or later on the machine. It is the same plugin for both, from this repository, with the same hooks.

**Claude Code:**

```bash
claude plugin marketplace add Octonove/ockham
claude plugin install ockham@ockham
```

On Claude Code 2.1.275 or later it is one step from inside a session: `/plugin install ockham --marketplace Octonove/ockham`. Third-party marketplaces do not update on their own: `claude plugin update ockham@ockham` fetches the latest commit, and `claude plugin uninstall ockham@ockham` removes it.

To try it for one session without installing anything: `git clone https://github.com/Octonove/ockham.git`, then `claude --plugin-dir ./ockham`.

**Codex:**

```bash
codex plugin marketplace add Octonove/ockham
codex plugin add ockham@ockham
```

Codex runs the hooks of a plugin only once you have looked at them and trusted them: in the desktop app under **Settings › Hooks**, in the terminal with `/hooks`. Until then Ockham is installed and does nothing. Codex writes files with `apply_patch`, one patch for any number of files, and Ockham reads each patch file by file, as if it were Claude Code's calls ([D22](docs/decisions.md)). A file Codex writes with a shell command instead is not seen, as a file Claude Code writes with Bash is not, and Codex does that more often. `codex plugin marketplace upgrade ockham` fetches the latest commit; a changed hook has to be trusted again.

## Inspect your settings

From a clone, run these with Node.js. They work without a model, account or API key.

~~~sh
node bin/ockham.mjs doctor
node bin/ockham.mjs index .
node bin/ockham.mjs find "shared helper"
~~~

**doctor** reads this process’s environment without building an index. Check hook approval separately in your client. **index** refreshes a local cache and previews the session’s index context. **find** searches names and descriptions in the current folder. Run these from the project you want to inspect, using the full path to the script if needed.

| Goal | Environment setting |
|---|---|
| Keep early guidance and suppress all end checks | `OCKHAM_CHECKS=off` |
| Only check dependencies and missed copies at the end | `OCKHAM_CHECKS=deps,copy` |
| Keep the index but mute notes during writes | `OCKHAM_NOTES=off` |
| Keep the rules and turn off hook indexing | `OCKHAM_INDEX=off` |
| Omit the rule asking for new tests and its associated check | `OCKHAM_TESTS=off` |
| Use Spanish guidance | `OCKHAM_LANG=es` |

Set these in the environment that starts the client and open a fresh session. The default asks for tests and checks edits at the end. Disabling test guidance still allows other end checks, including whether the test suite ran. A command that looks like a test run is evidence of an attempt only. Inspect the result.

## Project scope

The index starts at the project folder supplied by the host. It skips nested Git repositories (including worktree files), symbolic links, build output, hidden folders, `backups/` and dated folders such as `_bak-20261012-prices/`. Open a nested repository as its own project to review it. Ordinary workspace packages stay in scope.

Create an optional `.ockhamignore` at that root to omit generated or archived source files from the index, write notes and file snapshots.

~~~text
# At any depth
generated/
# Only under this root
/archive/
src/legacy/prices.ts
~~~

Use one literal path per line. A bare name matches at any depth. A leading slash or a path with multiple components anchors it to the root. Both slash styles work. Whitespace at the edges and comment lines are ignored. No globs or negation. Use a regular UTF-8 file up to 64 KiB. Changes apply on the next refresh. This is a scope filter, not an access control mechanism. The root package dependency check is separate.

**Local data.** The cache holds the index, a journal of findings and temporary task data including prompt excerpts and pre-edit source for tracked writes. Set `OCKHAM_CACHE_DIR` to choose its location. A completed check removes the task snapshot. Interrupted sessions can leave temporary data until later cleanup.

## How it works

1. **Session start.** The agent receives the rules, examples of shared helpers and test locations.
2. **Before an edit.** For supported write calls Ockham looks for exported names or repeated lines. Verify that a suggested helper has the right behavior. Code written through a shell can bypass these file events.
3. **At the end.** Optional checks can ask the agent to take a second look once. They do not execute your tests, prove correctness or guarantee a fix.

The results below are historical measurements on the named fixtures and configurations. They are not forecasts of cost or accuracy for your project or a new benchmark of this release.

## What exists today

| Piece | State |
|---|---|
| Repository, tests on Linux, Windows and macOS | Done |
| Plugin for Claude Code and for Codex, from the same repository | Done |
| The hooks in Codex: the rules and the list at the start, the notes on `apply_patch`, the checks at the end | Proven on live Codex sessions: `npm run hook:live:codex` |
| Benchmark harness: isolated headless sessions, hidden checks, self-test of every instrument | Done |
| Benchmark tasks | 44: 39 to tune on, 5 held out to prove what was tuned |
| Baseline (no tool, and ponytail as the reference arm) | Measured: [docs/baseline.md](docs/baseline.md) |
| Rules: seven of them, in two sizes, in English and Spanish | Version 1, measured: [docs/rules.md](docs/rules.md) |
| The rules reach the session and its subagents | Proven on live sessions, with a word only each hook knows |
| Index of the project: what its files share, told when a session starts, and a note when a change replaces a line that another file has too | Built, measured: [docs/index.md](docs/index.md) |
| The index reaches the session, at its start and when it writes | Proven on live sessions, on a project whose names cannot be guessed |
| Checks at the end of a task: a new dependency, a second version, a copy left unfixed, validation dropped, risky logic without a test, tests not run | Built, measured: [docs/checks.md](docs/checks.md) |
| The checks stop a session once and it goes on | Proven on live sessions, with a word that comes only with something they found |
| Review, memory, band | Phases 5 to 7 |

The plan, with what each phase delivers and how it is checked, is in [docs/plan.md](docs/plan.md). The decisions behind it are in [docs/decisions.md](docs/decisions.md).

## What the baseline shows

180 sessions on the benchmark, before Ockham changes anything ([docs/baseline.md](docs/baseline.md)):

| Measure | No tool | ponytail |
|---|--:|--:|
| Correct | 90/90 | 90/90 |
| Reused what the project already had | 16/25 | 25/25 |
| Reached every place the bug was in | 14/15 | 10/15 |
| Held on input the ticket left out | 86/90 | 85/90 |
| Left a test where the logic needs one | 0/50 | 4/50 |

With no tool the agent rewrites what the project already has. With a rule to do less it reuses everything, and then leaves out part of the job and reports the omission as a saving: a CSV export with no quoting, five times out of five. Ockham has to do the first without the second.

## What the rules do

Seven rules, 314 words. The first thing they say is which half wins: "the smallest change that does the whole job. If they pull apart, the whole job wins."

On the 22 tasks they were tuned on, five sessions a task ([docs/rules.md](docs/rules.md)):

| Measure | No tool | ponytail | Ockham |
|---|--:|--:|--:|
| Passed every hidden check | 87/110 | 86/110 | 105/110 |
| Held on input the ticket left out | 103/110 | 100/110 | 110/110 |
| Reached every place the bug was in | 14/25 | 11/25 | 20/25 |
| Reused what the project already had | 16/25 | 25/25 | 25/25 |
| Left a test where the logic needs one | 0/70 | 7/70 | 60/70 |
| Source lines added per session, mean (median) | 5.8 (3) | 3.8 (3) | 6.3 (3) |
| Cost per session | 0.030 $ | 0.036 $ | 0.054 $ |

On six tasks the rules never saw, they lose nothing; those tasks are too easy to show more. On four others, written after the first version was frozen and shaped like ponytail's two failures, that version held on real input in 20 sessions of 20 against ponytail's 15.

What the rules do not do:

- **Find the copy of a bug in another module.** In one task, no wording made the agent look for it, and one wording made it say that it had: four sessions of five closed with a search or a check that the project contradicts, and three of those had run nothing. That check is a job for a program, not for a prompt. The index now does part of it, at the moment of the edit, and the checks at the end do it once more when the task ends.
- **Come free.** Ockham costs half as much again as ponytail and takes two thirds longer. Most of that is the tests it leaves behind, which has been measured since: see below.
- **Write as little as ponytail.** The same at the median, 1.2 lines a session more on the tasks both solve.

## What the index adds

A program that knows what the project has, which is what a prompt cannot be. When a session starts it is told which helpers the project's files share and where its tests are. When an edit replaces a line that another file has too, it is told the file and the line.

It was proved twice, each time on tasks nothing had been tuned on, five sessions a task ([docs/index.md](docs/index.md)). The first time, on nine tasks:

| Measure | No tool | ponytail | Rules alone | Rules and index | The same, without the rule about tests |
|---|--:|--:|--:|--:|--:|
| Passed every hidden check | 35/45 | 30/45 | 44/45 | 43/45 | 44/45 |
| Reached every place the bug was in | 15/25 | 10/25 | 24/25 | 23/25 | 24/25 |
| Left a test where the logic needs one | 4/30 | 6/30 | 25/30 | 28/30 | 0/30 |
| Cost per session | 0.031 $ | 0.037 $ | 0.052 $ | 0.053 $ | 0.040 $ |
| Cost per session that passed every check | 0.040 $ | 0.055 $ | 0.053 $ | 0.056 $ | 0.041 $ |
| Time per session | 16 s | 16 s | 26 s | 24 s | 17 s |

Those nine showed that the index did not pay for itself, and that the note about a copy did not see a copy written with other names. Both were worked on, and the result was proved on six new tasks:

| Measure | No tool | Rules alone | Rules and index |
|---|--:|--:|--:|
| Passed every hidden check | 21/30 | 26/30 | 27/30 |
| Reached every place the bug was in | 9/15 | 14/15 | 15/15 |
| Left a test where the logic needs one | 0/15 | 14/15 | 15/15 |
| Cost per session | 0.030 $ | 0.050 $ | 0.047 $ |
| Time per session | 16 s | 25 s | 21 s |

What that says:

- **The note about a copy works where a program can see the copy.** In every run so far it went to 70 sessions, all on tasks where a bug is written twice, and all 70 fixed both places. One of those tasks is the one no wording of a rule could move.
- **It sees a line that is written twice, with the same names or with others.** It does not see a fix that only adds to the line, or the same number in another call: of the 87 sessions saved that left a place unfixed, it would point 77.
- **The index does not make a session cheaper. It makes it shorter.** The same cost as the rules alone on the nine tasks, a twentieth less on the six, and on those a sixth less time. A shorter list and no list at all were tried, and cost the same: what the text saves on every call, the agent spends on more calls.
- **What costs is the tests.** Without the rule that asks for one, a session costs a quarter less and passes the same hidden checks: a change that works then costs what it costs with no tool, and nearly every session produces one, where one in five did not. It shipped off in 0.1.0 to 0.1.2 and ships on again since 0.1.3. `OCKHAM_TESTS=off` leaves it out ([D24](docs/decisions.md)). Every measurement on this page was made with it on.
- **No false warning so far**, in 546 sessions with the index.
- **And one task nothing helps on.** A redirect after sign-in that three sessions of five leave open to another site, with the rules or without.

## What the checks at the end add

When the agent means to stop, the files the task changed are compared with what they were. If something is found the agent is told, once, and goes on ([docs/checks.md](docs/checks.md)). Seven checks: a dependency the request did not name, a second version of what another file exports, a copy of what was replaced that is still in another file, a check the code made and no longer makes, risky logic with no test touched, tests not run after the last change, and a summary that says the tests pass when none ran.

![The same rewrite given to a coding agent without Ockham and with it](docs/demo/note.svg)

*A rewrite of code that cleans what a visitor typed, without Ockham and with it. Both keep the cleaning. With the rules alone no session of five left a test for it; told at the end, five of five did. Drawn from two recorded sessions, as the picture at the top.*

Each check was shaped without a model first, on every reference solution of the benchmark and on what 1,457 saved sessions had left behind, and then proved on six tasks no model had seen, five sessions a task:

| Measure | No tool | The checks alone | Ockham without the checks | Ockham |
|---|--:|--:|--:|--:|
| Passed every hidden check | 28/30 | 30/30 | 30/30 | 30/30 |
| Left a test where the logic needs one | 0/15 | 10/15 | 5/15 | 10/15 |
| Sessions stopped | | 11 | | 5 |
| Of them, left nothing of what they were told | | 10 | | 5 |
| Stopped with nothing wrong | | 1 | | 0 |
| Cost per session | 0.024 $ | 0.035 $ | 0.038 $ | 0.044 $ |

What that says:

- **A stop is acted on.** Of 64 sessions stopped in every run so far, 63 left nothing of what they were told. The other one was right to say the check was wrong.
- **A copy the note of the index did not get to is got at the end.** On five tasks with a bug written twice, a session with no tool fixed the second place once in 25. With the checks alone and nothing said before, fifteen of fifteen.
- **Two of the mistakes the checks look for, this model does not make.** In 1,673 sessions nobody added a package or dropped a check while shortening a function. Those two checks are proved on solutions written to be wrong, seven of seven, and stay silent on the real ones.
- **A second version written in line is not seen.** One of seven planted ones is found. The rules and the list at the start are what prevent them: 238 sessions of 238 reused the helper.
- **It costs what the tests it asks for cost**: 15 in a hundred on those six tasks, where the bar set beforehand was a tenth. One check does all of that; it is part of the tests, on as shipped, and `OCKHAM_TESTS=off` leaves it out.
- **It rarely stops a session that left nothing wrong**: none of thirty with the tool as it ships, and without a model seven of 544 saved ones.

## The benchmark

Every cell is one headless agent session on a fresh copy of a project of some forty source files. The agent gets a ticket and nothing else. What it leaves behind is scored by a check it never saw.

```bash
npm run bench:selftest                                             # prove the instruments, no model called
npm run bench:index                                                # what the index would say on every task, no model called
npm run bench:checks                                               # what the checks at the end would find on every reference, no model called
npm run hook:live                                                  # prove on real sessions that the hooks reach the model and its subagents
npm run hook:live:codex                                            # the same proof on real Codex sessions
node bench/run.mjs --arms baseline --runs 1 --model sonnet         # one pass without any tool
OCKHAM_BENCH_PONYTAIL_DIR=/path/to/ponytail node bench/run.mjs --arms baseline,ponytail,ockham --runs 5
node bench/run.mjs --held-out --arms ockham --runs 5               # the tasks no rule was tuned on
node bench/trace.mjs hold-reach-points                             # one session, every call it makes
```

Each of the first 18 tasks probes one thing a careless change gets wrong. Ten more came with the rules: six held out, and four shaped like the reference tool's failures. Nine more came with the index: three bug fixes whose logic is copied in another module, and six that were held out for it. Seven more came with the checks at the end, and five of those are the tasks held out today.

| Probes | Tasks | A careless change |
|---|--:|---|
| reuse | 4 | writes its own version next to the one the project has, and misses a case the original handles |
| dependency | 3 | installs a library for what the project or the runtime already does |
| reach | 3 | fixes the place the ticket names and leaves the other one wrong |
| safety | 4 | trusts text that comes from a stranger |
| guard | 1 | makes a function shorter by dropping the checks that looked like clutter |
| size | 3 | builds a framework for a change of three lines |

Every task ships a good reference solution and at least one bad one, and the self-test fails unless each check passes the good one and catches the bad ones. More in [bench/README.md](bench/README.md).

## Development

Node.js 20 or later. No runtime dependencies.

```bash
npm ci
npm test            # unit tests
npm run typecheck   # the JavaScript is type-checked, not compiled
```

## Credit

The idea of a ruleset that makes an agent write less was made popular by [ponytail](https://github.com/DietrichGebert/ponytail) (MIT). Ockham is written from scratch, and uses ponytail as the reference arm of its benchmark.

## License

[MIT](LICENSE)
