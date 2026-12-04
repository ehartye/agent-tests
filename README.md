# agent-tests

Test-efficiency toolkit for coding agents, for Claude Code and Codex on Windows and macOS.

Agent-built projects accumulate huge test suites, and local runs and CI slow every change. agent-tests helps an
agent structure tests by project phase and risk from the start, and audits an existing suite for what is
unnecessary. The measure is efficiency: protection per unit of cost, not test count and not speed alone.

## Install

Install from the hartye-plugins marketplace in Claude Code.

    /plugin marketplace add ehartye/hartye-claude-plugins
    /plugin install agent-tests@hartye-plugins

Before managed commands, run the `tests-setup` skill. It copies a managed runtime outside the plugin cache and installs
its dependencies. Node.js 24 or newer is required for those commands. A bounded manual source-only audit needs no
managed setup; see [source-only audit](references/source-only-audit.md) for inspected-scope and evidence limits.

In Codex, refresh the marketplace and install the plugin.

    codex plugin marketplace upgrade hartye-plugins --json
    codex plugin add agent-tests@hartye-plugins --json
    codex plugin list --marketplace hartye-plugins --json

Check the installed version and run `tests-setup` before managed commands. Start a new conversation if the updated skills have yet to appear.

## Skills

| Skill | Use it to |
|---|---|
| `tests-setup` | Install, check and repair the managed runtime |
| `test-strategy` | Structure tests by phase and lane for a new project, and write testing rules for agents |
| `test-audit` | Audit an existing suite and get a verdict per test file |

## What the audit looks for

1. Redundant coverage: test files sharing a subject, repeated seed sweeps, duplicate titles.
2. Compat, legacy and fallback tests, judged against who actually consumes the code.
3. Tests that break beside a second worktree or from another working directory: fixed ports, fixed or timestamp-named temp or database paths (`worktree.shared-tmp`, `worktree.fixed-db-file`, `worktree.timestamp-tmp-path`; a database file inside a `mkdtemp` directory the file made is quiet, one in an untraced directory is flagged with a note), absolute paths, reads of `.git`, writes under `process.cwd()` (`worktree.cwd-write`) and repository files located from it (`worktree.cwd-locate`). These are review hints, not verdicts; file-system pollution is a minority cause of flakiness in the measured studies.
4. Tests not tied to a risk tier or lane, tests with a subject no risk-map area covers (`wiring.unmapped-subject`), and critical areas nobody tests.
5. Tests that run too often: full suites in hooks or builds, watch-mode test scripts, CI on every push, Windows and macOS matrices on the push path.
6. Tests that may assert nothing, named by title and line (`no-direct-assertions`), and skipped cases, declared or conditional, with their reasons. A workflow `paths:` filter is a trigger, not an ownership list; the scan does not map workflow steps to test files.

The CLI gathers evidence and never judges. The skill's rubric turns evidence into verdicts: keep, demote, merge, rewrite,
quarantine or delete.
The audit also advises on architectural causes of testing cost: shared dependency fanout, repeated setup, multiple
asset pipelines and duplicated verification ownership. It compares changes to boundaries or artifact contracts with
their time, risk, complexity and maintenance implications before recommending a redesign.

## References

The skills cite public sources for their rules and label opinions.

| File | Covers |
|---|---|
| `references/doctrine.md` | How much to test and how often: efficiency, run frequency, test size, flaky tests, affected-only runs, compat tests, CI for a solo developer, risk tiers, mutation testing |
| `references/craft.md` | How to write a good test at each level: a function or class (assertions, test doubles, test data, property-based tests), a feature (integration, contract and end-to-end tests, time, isolation, third-party APIs) and the suite (ownership, determinism, coverage, legacy code, agent-written tests) |
| `references/architecture-cost.md` | Advisory investigation of architecture that makes tests costly, including complete generated-asset inputs and final verification ownership |
| `references/node-profiling.md` | Optional Node 24+ reporter, per-file and overall duration, provenance limits and repeatable lane experiments |
| `references/candidate-evidence.md` | Explicit checked observation of Node-test/Vitest children, content/path/index identities, native counts and honest reuse limits |
| `references/scan-rules.md` | What the newer and changed scan rules mean, the remedy to recommend and a planted example of each: `worktree.timestamp-tmp-path`, `worktree.cwd-write`, `worktree.cwd-locate`, `wiring.unmapped-subject`, `shim.title-marker`, `redundancy.shared-subject`, `wiring.drift`, `wiring.inventory-incomplete` and Python `wiring.opaque-test-registration` |
| `references/inventory.md` | What the scan can and cannot see: the Python adapter (how Python tests, subjects, tags and lanes are read statically, and what stays unknown), the language census (other languages counted by name only), the `inventory` object with its scoped notes, the incomplete-inventory statement in the report, the scoped `wiring.inventory-incomplete` rule, and why a missing `inventory` key does not mean the inventory is complete |
| `references/worktree-check.md` | The opt-in `worktree-check` command: options, the three verdicts, the report fields, error codes, a runnable example, its cost and its limits |
| `references/mutation-evidence.md` | Read-only mutation verdicts, exact native assertion scope, frozen judging, raw restoration and honest partial composition |

## Risk map

`.testing/risk.yml` is committed to the project. It records the phase (`dev`, `test`, `production`), who consumes the code
(`consumers`), the lanes, cost weights, and which areas are `critical`, `standard` or `low`. `risk-draft` proposes it; the
owner confirms it once.

## CLI

Skills run the CLI through the checked launcher, never from PATH:

    node "<plugin-root>/scripts/run-managed.js" <command> [--root <dir>]

| Command | Output |
|---|---|
| `capabilities` | Name, version, standalone CLI `commands`; checked launcher adds `launcherCommands` from its helper dispatch map |
| `risk-draft [--write]` | A draft risk map; `--write` creates `.testing/risk.yml` if absent |
| `scan [--out <new-file>]` | Evidence report as JSON (`agent-tests/evidence@1`); `--out` saves an artifact with producer identity and prints a byte/hash receipt |
| `report [--timings <file>] [--max-files n] [--max-per-rule n] [--out <new-file>]` | Ranked, capped Markdown with optional saved Vitest/Jest file timings; `--out` saves a citable artifact with producer identity and prints a byte/hash receipt |
| `worktree-check [--runs n] [--command "<cmd>"] [--timeout-seconds n] [--no-install]` | Opt-in: runs the test command alone, then in the root and a second worktree of HEAD at the same time, and prints JSON (`agent-tests/worktree-check@1`) with a verdict of `hazard-observed`, `no-hazard-observed` or `baseline-failed`. It runs the project's tests and never runs from `scan` or `report`; see [references/worktree-check.md](references/worktree-check.md) |

Standalone CLI failures are one JSON line on stderr (`{"error":{"code","message","hint"}}`), with exit code 2 for a
usage error and 1 otherwise. Helpers have their documented evidence contracts; mutation integrity refusal exits 2.
A broken runtime is reported as JSON too (`E_RUNTIME_BROKEN`), so an agent never has to read a stack trace.

Keep a static audit with `node "<plugin-root>/scripts/run-managed.js" report --root "<project>" --out "docs/evidence/audit.md"`.
The parent directory must already exist; relative output paths are relative to `--root`, not the shell directory.
Existing destinations are never replaced. Without `--out`, stdout is unchanged. See [saved audit artifacts](references/audit-output.md)
for JSON output, atomic publication, producer identity and limits. The checked launcher remains version-matched;
cite the artifact and its receipt instead of treating an absolute plugin-cache path as a durable identity.

The checked launcher also accepts `candidate-evidence observe node-test|vitest` and `candidate-evidence check` as an
explicit standalone helper. Observation runs project tests; scan/report stay static. See the [portable usage and
input-scope limits](references/candidate-evidence.md) before recording or checking a receipt.

`mutation-verdict classify --input <absolute-bundle.json>` is a separate read-only helper for acquired mutation
evidence. It does not launch tests or change source. A valid diagnostic exit can be `unclassified`; it never means
candidate success. See [mutation evidence and native qualification limits](references/mutation-evidence.md).

`scripts/server-probe.mjs` is a directly runnable, dependency-free, read-only script (not a launcher command): `node "<plugin-root>/scripts/server-probe.mjs" --port <n> --expect closed` checks a local port before a browser server starts. See [server readiness preflight](references/architecture-cost.md).

The managed launcher also exports one browser-safe Playbot evidence module:

    node "<plugin-root>/scripts/run-managed.js" playbot-export --out <game-vendor-directory>
    node "<plugin-root>/scripts/run-managed.js" playbot-export --out <game-vendor-directory> --verify
    node "<plugin-root>/scripts/run-managed.js" playbot-export --out <game-vendor-directory> --verify --require-current

The three-file pin contains the actual module, its TypeScript declaration, final digests, producer version and source fingerprint.
Verification is read-only. It authenticates the three-file inventory and its declared payload digests, then compares
both module and declaration bytes with the actual producer (normalizing CRLF). Matching contract and module bytes return
`valid:true` and `current:true`; unrelated producer version or whole-runtime fingerprint updates add informational
`drift` with `bytesIdentical:true` without failing verification. This does not authenticate a historical producer or
endorse metadata edits. Changed payloads, corrupt pins and malformed inventories fail. `--verify --require-current`
(or API `requireCurrent:true`) is retained to confirm producer-source contract verification (source-less API verification
returns `current:null` and fails `requireCurrent:true`). Exact provenance returns `current:true` without `drift`.
Export updates the owned pin only when contract bytes or inventory differ (returning `changed:false` without rewriting
`PLAYBOT_VERSION.json` on unrelated plugin updates) and refuses foreign output files. Verification never refreshes or
relabels a pin.
Games import `playbot-contract.mjs` directly; no tool process runs per bot beat.

`validateConfig` checks the common run envelope against declared adapter capabilities.
`createRunRecorder` records effective policy, independent game/bot seeds, origin, transport,
cooperative budgets, confirmed action outcomes, refusals and fallbacks. `snapshot` returns JSON;
`summarizeRun` produces a compact text summary. Game adapters retain their directors, rules,
local option validation, stop precedence, clocks, watchdogs and cleanup.

Adapters can preflight JSON observation options, provenance, static checks and artifact references with
`validateJson`, `validateProvenance`, `validateVerdict` and `validateEvidence` before setup or subscriptions.
These return detached, validated JSON data; native callbacks remain outside the observation data.
The recorder uses those same validators when accepting final reports.

Call `attempt` before delivery, retain its action ID, then `confirm` only after observing the actual
result. A forbidden alternate route records input failure and throws before delivery.
Adapters can then call `attachEvidence({evidence, native})` with actual artifact references; this
operation preserves the closed failure verdict, action counters and termination. JSON inputs must
contain plain, enumerable data without getters, hidden/symbol properties or sparse arrays. Signed
integer seeds are preserved; each game retains its own seed normalization.
Ordinary-input admission requires browser transport and complete forbidden-fallback accounting. Diagnostic snapshots
are sampled, but action/refusal/fallback counters are always collected; omitted tail events are counted.
Exact serialized bot continuation is unsupported in contract version 1.

## Status

Version 0.16.0 decouples Playbot pin verification and export from whole-plugin version and source-fingerprint churn. `playbot-export --verify` (including `--require-current`) evaluates contract and module bytes (`valid:true`, `current:true`) and reports unrelated plugin version or fingerprint changes as informational `drift` (`bytesIdentical:true`), while `playbot-export` returns `changed:false` without rewriting `PLAYBOT_VERSION.json` when contract bytes match. `references/node-profiling.md` also clarifies that `profile-setup.mjs` is a temporary diagnostic overlay and must not be committed.

Version 0.15.0 imports Vitest and Jest suite timings and reports the longest file’s share of the matched window. Audits identify rejected `@subject` declarations, standalone browser drivers, and worktree hazards tied to resource operations. Native qualification now retains held Vitest publication incidents and rejected worker CPU profiles for investigation. See [saved audit artifacts](references/audit-output.md).

Version 0.14.0 reads Python tests. Test files named `test_*.py` or `*_test.py`, and files a workflow command names (`python -m unittest a.b`, `pytest tests/x.py`) that define tests, are parsed statically with a WASM tree-sitter parser (nothing executes Python): tests, assertions, subjects from project imports, `# @lane` tags and lanes from lane-named pytest markers, and the pytest or unittest runner inferred from the tests. Python is now `supported` in the `inventory` object, and an area it cannot fully see (`load_tests`, an imported test class from a project module, a non-literal dynamic import, a facade import through `__init__.py`, a custom `python_files`, an unparsed file) is reported as `wiring.inventory-incomplete` inside the scope of that note rather than as uncovered. A parse failure never aborts a scan, and a parser that cannot load is reported as a broken runtime. The managed install now runs `npm ci --ignore-scripts`. JavaScript-only repositories never load the parser and their output is unchanged. See [test inventory](references/inventory.md).

Version 0.13.0 reports an incomplete test inventory instead of false "uncovered critical" findings. A language census counts test-named files in Python, Go, Ruby, PowerShell, Java, Kotlin, C# and PHP by file name only; when any are found the scan JSON gains an optional `inventory` object, `report` adds `Languages` and `Inventory incomplete` lines, and a critical area with no covering test that holds a file other than JavaScript or TypeScript is reported as `wiring.inventory-incomplete` (coverage unknown) rather than `wiring.uncovered-critical`. A report that finds no tests with an unknown runner now says a zero count does not prove the project has none. JavaScript-only output is unchanged. See [test inventory](references/inventory.md).

Version 0.12.0 adds `scripts/server-probe.mjs`, a dependency-free, read-only preflight for local dev servers that runs without the managed runtime. It probes a loopback port (both `127.0.0.1` and `::1` by default) with a bounded timeout and reports `responding`, `occupied-no-http-response`, `closed` or `unreachable`, so a listener that accepts TCP but never answers HTTP can be found before a browser run starts, instead of stalling Playwright's first availability request, which has no timeout. It never kills a process or claims who owns a listener. See [server readiness preflight](references/architecture-cost.md).

Version 0.11.0 makes four audit-scan rules say what they found and stop flagging safe code. `no-direct-assertions` now names the tests (`noAssertionTests`), and declared skips are exempt from it. Skipped cases are reported, declared and conditional, with `ctx.skip` reasons; a Playwright-style `test.skip(cond, reason)` inside a test body is a conditional skip, not a test. `worktree.shared-tmp` no longer flags object-property data rows or absence checks, and `worktree.fixed-db-file` is quiet when the file is joined to a directory the file made with `mkdtemp`, and otherwise carries a note that path uniqueness is unresolved. The path-filter CI finding now says a `paths:` filter is a trigger, not an ownership list. See [scan rules](references/scan-rules.md).

Version 0.10.1 puts managed-runtime readiness first in the test-strategy skill and states what setup writes: the missing-runtime message now names the managed home and says setup never writes in the project or the plugin, and the skills say a read-only review may run setup unless its brief forbids installs or network access.

Version 0.10.0 adds opt-in `scan`/`report --out` with immutable file publication, producer identity and exact-byte receipts. Existing stdout and checked-launcher behavior remain unchanged; see [saved audit artifacts](references/audit-output.md).

Version 0.9.0 adds the opt-in `worktree-check` command, which runs a project's test command once alone and then in the root checkout and a second git worktree of HEAD at the same time and reports whether a failure appeared only in the concurrent runs (`hazard-observed`, `no-hazard-observed` or `baseline-failed`), always removing the second worktree and its branch. It never runs from `scan` or `report`. The output-symlink test now skips with a reason when symlinks are refused, and the held `candidate-native-progress` case is less likely to time out under load. See `references/worktree-check.md`.

Version 0.8.0 makes the audit scan quieter and adds hazard rules. `shim.title-marker` stays title-only but no longer matches bare fallback or compat wording; `redundancy.shared-subject` findings carry the shared title words and an optional `overlap` number that the report uses to rank ties; `worktree.timestamp-tmp-path`, `worktree.cwd-write`, `worktree.cwd-locate` and `wiring.unmapped-subject` are new review hints; and `wiring.drift` no longer reports roots that a `folder/**` area already covers. Every new rule is a review hint, not a verdict. See `references/scan-rules.md`.

Version 0.7.0 adds the read-only mutation evidence helper, bounded exact-version native reporter adapters and
reviewed builtin assertion profiles. It verifies raw source/restoration, independent judging and declared input
identity, and keeps historical mutation counts separate from strict results. See the linked qualification limits.

Version 0.6.1 centralizes physical test-fixture allocation and converts fixture file URLs correctly for space paths.
The original 0.6.0 tag retains failed Windows/macOS fixture checks; public helpers and refusal behavior are unchanged.

Version 0.6.0 adds read-only `candidate-evidence progress --attempt PATH`, immutable before-spawn identity
and sealed native owner progress for new candidate receipts. Node observations use TAP; Vitest 5.0.3 uses
its public reporter API with an owned JSON destination. Other Vitest versions retain terminal observation
with unsupported owner progress. Argument admission is now strict per action. Legacy receipts remain
parseable subject to source/toolchain identity; progress never authorizes acceptance, reuse or cleanup.

Version 0.5.1 resolves temporary fixture parents to physical paths before profiling, including macOS temp aliases.
The opt-in helper and its nonphysical-parent refusal are unchanged.

Version 0.5.0 adds an explicitly selected Inspector worker CPU profiling helper, weighted summaries and
setup-preserving recipes. Native correctness, profile completion and cleanup remain separate evidence.
Reachable operational advice covers bounded browser reuse, evaluated data, retry/budget admission and causal paint.

Version 0.4.4 preserves publication triggers and platform obligations in CI advice. Mixed publication/validation
findings identify the actual suite step, respect event conditions and distinguish configured work from execution
and billing. Dry runs and similarly named scripts are not treated as publication.

Version 0.4.3 runs Playbot export and verification through aliased parent directories while keeping imports inert.
It fixes the CLI entrypoint skipped by physical-path aliases, including macOS temporary directory aliases.

Version 0.4.2 advertises managed helper commands and verifies byte-identical Playbot pins without rewriting
provenance metadata. Use `--verify --require-current` for exact producer identity at release gates.


Version 0.3 includes static audits for TypeScript and JavaScript projects (the languages whose tests it parsed then; Python tests are parsed now, see Known limitations) using vitest, jest or Node's test runner,
an optional Node reporter, and explicitly invoked observational candidate evidence for Node-test/Vitest. Scan and
report never run tests. Candidate observation does not select lanes, suppress checks or authorize integration.
CI charges and statistical flakiness are not measured; remediation and wider runner/language support remain separate work.

Version 0.3.1 adds explicit Svelte component subjects and advisory evidence for full test suites chained into build scripts.

Version 0.3.2 marks possible helper-based test registrations as incomplete inventory (`+?` in Markdown), preserving the
JSON count of recognized declarations. Its skills distinguish audit-only requests from authorized implementation and
shipping, keep full merge checks until a replacement is verified, and measure cold selection/setup cost before choosing
an edit lane. Current invalid-input behavior is separate from old-format preservation obligations.

Version 0.4 adds the portable Playbot configuration/recording contract and checked pin export described above.
It supplies evidence and validation, rather than a common game director or input executor.

## Known limitations

- JavaScript, TypeScript and Python tests are parsed. Python is read statically with a WASM tree-sitter parser (nothing
  executes Python), so marks registered by plugins or hooks, `pytest_generate_tests`, non-literal parametrization,
  `load_tests` results, `collect_ignore` and pytest or unittest settings other than `python_files` stay unknown, and
  markers that are not named edit, merge, scheduled or release (such as `slow` or `db`) are not mapped to lanes. Test files
  in Go, Ruby, PowerShell, Java, Kotlin, C# and PHP are counted by conventional file name but not read: the scan reports
  them as an incomplete inventory, and a critical area it cannot see tests for is reported as `wiring.inventory-incomplete`
  (coverage unknown) rather than uncovered. A Python area is reported that way only inside the scope of a Python note.
  Tests with unconventional names and inline tests are not counted at all. See [references/inventory.md](references/inventory.md).
- Pattern detectors also match strings inside tests that are about those patterns, including this repository's own tests.
  Findings are evidence for the agent to read, not verdicts.
- Discovery skips `.local`, `.playwright-mcp`, `test-results` and `playwright-report` so archived checkouts and generated reports do not
  inflate the current suite. Test support modules and root Playwright/Jest/Vitest configs are checked for worktree
  hazards without being counted as tests. Runner detection reports the primary unit runner, not every browser tool.
- Subjects are found through relative imports, `require()` and dynamic `import()` of project files, plus `@subject`
  tags and exact/single-wildcard `paths` in a direct JSON `tsconfig.json` (including `baseUrl`). Inherited configs,
  JSONC and bundler-only aliases remain unresolved, so those tests can still have no subject and show as untiered.
  Explicit `.svelte` imports count as component subjects; component bodies are not parsed as tests.
- Build-gate evidence follows literal local package scripts from `prebuild`, `build` and `postbuild`, stopping on cycles.
  Cross-package selectors, forwarded script arguments, unknown runner options/filters and arbitrary shell/JS wrappers remain unresolved. A finding can
  describe an intentional release gate: confirm its purpose and replacement protection before separating tests from builds.
- Churn needs git history. It is `n/a` in a shallow clone (the usual CI checkout), outside a repository, and for tests with
  no resolvable subject. A test's creation commit is not counted as an edit.
- The parser reads files through TypeScript 7's JS API, which its authors label `unstable`; the dependency is pinned
  exactly. The parser and resource-use detector share the syntax tree. A file it cannot parse is reported with the `unparsed` flag, not skipped.
- Test counts are recognized static declarations, not native expanded cases. `wiring.opaque-test-registration` flags
  literal-title curried calls with inline callbacks at module/recognized-suite scope; the provider is unknown and
  `+?` marks that uncertainty. Ordinary callback APIs can match, and other helper shapes can remain undetected.
  Inspect the helper and compare the native inventory before judging a zero count or omitting checks.
- Drift detection ignores a one-segment catch-all such as `src/**`, so a new directory under `src` is reported until it
  has its own area; add areas by hand for anything nested deeper than the draft looks.

## Development

    npm ci

Before the first `npm test`, install the standalone exact-version native qualification dependencies with
`npm ci --prefix tests/fixtures/mutation-native` and `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`. See the
[fixture setup instructions](tests/fixtures/mutation-native/README.md) for PowerShell. These are dev-only dependencies;
the managed runtime installs with `--omit=dev` and needs neither framework nor a browser to read mutation evidence.

    npm test
    npm run typecheck

CI follows the plugin's own doctrine: one non-blocking Ubuntu job per pull request (path-filtered, drafts skipped, newer pushes cancel older runs), and the Windows and macOS runs on demand, weekly and on release tags.

Vitest runs at most two workers to bound native parser processes and memory. Real-native restart boundaries run in the ordinary suite;
the 1,200-file production-threshold stress workload runs on manual, weekly and release-tag CI. To include it locally, set
`AGENT_TESTS_STRESS=1` for `npm test`. The production parser still restarts after 1,000 files.

## License

MIT
