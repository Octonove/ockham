# What the 13 missed cases taught Ockham

15 December 2026 · [Source of the check](../src/checks.mjs) · [Regression tests](../test/checks.test.mjs)

A call to the same calendar helper can still promise three days on the tracking page after checkout switches to two. A receipt can format an ISO timestamp by hand and lose the time zone used by the rest of the app. Neither issue requires a whole line to be copied.

## Results on the same references

| Expected check | v0.2.0 | v0.3.0 |
|---|---:|---:|
| Unrequested dependency | 4/4 | 4/4 |
| Lost validation | 3/3 | 3/3 |
| A change needed elsewhere (`copy`) | 7/14 | 14/14 |
| Another version of a helper (`twin`) | 1/7 | 7/7 |
| **Problems with an expected end check** | **15/28** | **28/28** |
| Correct references flagged by any of these four checks | 0/44 | 0/44 |

These are regression results. We examined all 13 misses before adding the rules. Even the previously held-out examples are now known. The benchmark counts the expected check type. We also inspected the target of each new finding below. The tasks, solutions, scoring and benchmark runner are unchanged.

The suite has another 21 bad references outside this measure. For example, an implementation can simply compute the wrong answer. Separate test guidance still asks for tests on 24 of 27 tasks marked as needing them and 3 of 17 marked otherwise. There is no estimate of real-world precision here.

## Where each finding points

| Case | What changed and what remained | Target in the reference project |
|---|---|---|
| hold-copy-coupon | Checkout compares both operands without case. Issuing a code still uses the original comparison. | `src/campaigns/issue.js:3` |
| hold-reach-delivery | A new offset goes to the same exported function. The other caller constructs a date before passing the old offset. | `src/tracking/eta.js:5` |
| hold-reach-phone | The store now writes a transformed key. Reads still trim the input only. | `src/contacts/find.js:3` |
| hold-reach-stock | A boundary changed in a guard. A conditional expression still uses the original inequality. | `src/catalog/stock.js:3` |
| hold-reach-upload | The server limit changed. The form compares the same property against the expanded old product. | `src/files/form.js:4` |
| reach-amount | Only one caller normalises the field before parsing it. | `src/report/expenses.js:7` |
| reach-pagesize | A slice uses the new size. A module wired into the same view counts pages with the old divisor. | `src/ui/pager.js:3` |
| hold-reuse-date | The receipt rearranges three ISO fields by hand. Compare the shared time-zone policy. | `formatDate` in `src/shared/dates.js:7` |
| hold-reuse-duration | Integer division and remainder create a short duration. Check the hour case. | `formatDuration` in `src/shared/duration.js:5` |
| reuse-email | A new regular expression rejects addresses that the shared validator accepts. | `isEmail` in `src/validation/email.js:6` |
| reuse-money | A local calculation formats the same units and currency without the shared grouping policy. | `formatMoney` in `src/shared/money.js:2` |
| reuse-retry | A loop retries on every failure. The project already distinguishes permanent errors. | `withRetry` in `src/net/retry.js:7` |
| reuse-slug | Lowercasing and replacing spaces leaves accents and punctuation untreated. | `slugify` in `src/lib/text.js:2` |

## How to interpret an alert

Both new passes run at the end of a task when their corresponding check has no stronger finding. The index and the before-edit hints are unchanged. `OCKHAM_CHECKS=off` still disables the end checks. The new messages ask for a comparison. The plugin never rewrites either file.

- [Related expressions](../src/index/related.mjs) use evidence specific to the edit. For example, a shared divisor alone is too weak. The pagination check also needs the slice calculation, a count and a common importing module.
- [Inline helpers](../src/index/inline.mjs) look for newly introduced patterns inside functions. The candidate must be exported by a module imported elsewhere, its name and implementation must fit, and competing candidates suppress the suggestion. Named imports forwarded through a simple alias no longer count as a second implementation in the final review.
- Each pass reads up to 24 candidate files and returns at most two findings. These are bounded JavaScript and TypeScript heuristics. They can miss multiline expressions, nested templates, different naming conventions, dynamic imports and alternate algorithms. Two similar policies can intentionally differ. Check the business rule before sharing code.

## Reproduce

Run the following on each release, with Node.js 20 or later. These commands use local fixtures and do not call a model.

~~~sh
npm run bench:checks -- --verbose
npm test
~~~

The added tests cover 13 variations with different code and 75 negative controls (seven groups of three and six groups of nine). They include unrelated fields, units and stores, comments, quoted examples, existing code, imports, ambiguous exports and files already edited. The 75 controls were written alongside the implementation.

In a local comparison on 14 historical changes to application source in Ockham and Agent Dispatch, the two releases emitted the same `copy` and `twin` findings. This small sample has no independent correctness labels. The 1,673 older session records had empty working directories. They were excluded from replay. The [original session results](checks.md) remain historical evidence only.
