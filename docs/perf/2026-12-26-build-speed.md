# Build speed on the 8 GB M1 laptop

Wall seconds. Tables show runs made close together; runs left out are listed under them. Raw data: `scripts/perf/results/`. Flame graphs: `flame-before/`, `flame-after/`.
Other sessions were using the Mac throughout, so compare runs made close together (`bundle.tsv`, `jest-final.tsv`).

## Ranked bottlenecks

| # | Bottleneck | Evidence | Fix |
|---|---|---|---|
| 1 | Every new worktree prepared all of node_modules for tests again | first run 3-4x a repeat | package files share one cache: `scripts/shared-cache-transformer.js` |
| 2 | `trails-screen.test.tsx` sat through real timers | about 40 s, 10 s of it computing | held clock |
| 3 | Seven test workers on 8 GB | 52 and 87 s, against 17 s with four | `maxWorkers: "50%"` (4 here; fewer on small CI machines) |
| 4 | All 1,849 lucide icon modules bundled | 4,858 modules | `scripts/babel/lucide-icons.js`; now 3,083 |
| 5 | Seven bundler workers on 8 GB | more computing for no more speed | three when memory is 8 GB or less |
| 6 | Type check started over each time | 7 s every time | `incremental` |
| - | Several sessions running heavy jobs at once | the same old bundle: 90.0 s busy, 37 s quieter | owner's choice: one heavy job at a time |
| - | Disk 98-99% full, 4-7 GB of swap in use | 3.9 GB free | owner's choice: clear space |

## Before and after

| Job | Before | After | Faster |
|---|---|---|---|
| All tests, brand new worktree | 193.7, 178.6 | 48.1, 46.5 | 3.9x |
| All tests, repeat | 77.2, 57.4, 49.3 | 19.3, 22.3 | about 2.5x |
| Slowest test file alone | 46.5, 39.9 | 6.7, 6.8 | 6.4x |
| Type check, nothing changed | 8.0, 6.9 | 3.1, 2.5 | 2.7x |
| Type check, one shared file changed | 8.0, 6.9 | 3.5, 3.5 | 2.1x |
| iPhone bundle, empty cache | 37.7, 36.5 | 24.1, 32.7 | 1.3x |
| iPhone bundle, repeat (one run each) | 17.9 | 12.4 | 1.4x |
| Web bundle, empty cache | 67.2, 64.0 | 57.6, 42.9 | 1.3x |
| iPhone bundle size | 10 MB | 8.3 MB | 17% smaller |

Left out, from the busiest times, all before the fixes: tests with an empty cache 321.6 (7 failed); repeat 54.7
(2 failed); iPhone bundle 90.0 empty, 22.2 repeat. After the fixes with seven workers, before the limit: repeat 52.5 and
87.1 (1 failed). With four workers under trial: 17.1.

The first brand-new-worktree "before" (193.7) had 3 failures on a busy Mac; 178.6 passed fully. The 48.1 "after" ran
before the worker limit was set. "Brand new" assumes another worktree has run the tests since the last package change.
The bundler does not share its cache between worktrees: a new one took 24.3 s after these changes.

## No real change

- First type check: 7-8 s before, 7.0 s after.
- Unit tests: 3.0 s, not changed.
- Test run with a completely empty cache (once per computer): 152-157 s after, against 179-194 s before.
- Fewer bundler workers alone: 34.6 s against 36.5-37.7 s. The saving is computing (82 against 110 CPU s).

## Checks

- 585 Jest, 948 unit and 7 icon tests pass; type check passes; iPhone and web bundles build.
- 13 mistakes planted in the code behind the trails screen were all caught by its faster tests.
- On main (ee6fb6e) with every fix: type check passes, 613 of 613 tests pass twice, in 19.8 and 13.9 s. Without the
  fixes, one run there with an empty cache took 148.7 s and failed 3 tests; those files pass alone with the fixes.
- The branch starts from 522f685. Merging main conflicts in one place in `trails-screen.test.tsx`: keep the branch's
  version, with the heading changed to "Worth the drive".
- The icon change alters the shipped bundle. Checked on web at 390x844 and by bundling for iPhone, not run on iOS.
- Some runs on a busy Mac failed 1-7 tests, before the fixes and twice with them but seven workers. None has failed with four.
- Not measured: cloud (EAS) builds, native Xcode builds, installs.
- After changing the icon plugin, start the bundler with `--clear`: Metro does not notice that file.
