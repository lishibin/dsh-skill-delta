# Contributing to Skill Delta

Thank you for helping improve an independent DSH plugin. Reproducible examples, documentation fixes and patches are welcome. Please keep user data, credentials and real chat logs out of reports.

## Development

Use a Node.js version supported by your DSH installation. The standalone checks require Node.js 22 or newer. No dependency install or model account is needed for the following commands.

```sh
node cli.mjs verify
node cli.mjs plan
node --test test/*.test.mjs
node scripts/build-demo.mjs --check
```

The command implementation lives in `index.mjs`. Experiment validation, request generation and local scoring live in `src/`. The browser client subscribes to the DSH command settlement event. Its sidebar displays an isolated copy of the public example. Edit `web/client-entry.js`, `web/report.html`, `web/report.js` or the shared `src/text.mjs`, then run `node scripts/build-demo.mjs` and commit the regenerated `client.js` and `demo.html` together.

## Public replay

GitHub Pages serves `docs/` from `main`. Run `node scripts/build-site.mjs` after changing the public capture or the two-file starter in the Chinese README. The build uses Info-ZIP's `zip` command. Verify the recorded answers and the extracted starter with `node scripts/build-site.mjs --check` (requires `unzip`). Never include private prompts, outputs or account data. The replay uses local static files and requires no API key.

Run `node scripts/replay-grader.mjs` to reproduce the offline comparison in the [case study](https://lishibin.github.io/dsh-skill-delta/field-notes.html#regrade). It verifies the original recording, drops the owner tag requirement and reports which of the same 16 answers now pass.

For a browser check, serve `docs/` locally. Compare the Chinese and English views, try `#s1-conversion`, `#s2-checkout` and `#s3-checkout`, then copy a link and reopen it. Check the original texts against `results/flash-1214.json`. English translations are reading aids. Grading uses only the original Chinese answers.

## DSH Web

To preview a local checkout, install it into a disposable Web profile. The commands below are for a POSIX shell.

```sh
export DSH_HOME="$(mktemp -d)"
dsh --profile web --dump-config >/dev/null
dsh plugin --profile web add "$PWD"
dsh --profile web --host 127.0.0.1 --port 0 --no-open
```

Use the private URL printed by that process. Do not include it in issues or screenshots. Check the sidebar, select a case, switch sections and export a plan. From a workspace, use the slash menu to run `/skill-delta sample`, `/skill-delta show conversion 1` and `/skill-delta plan`. No paid requests are required for these checks.

## Integration checks

The optional probes need a directory that can resolve the corresponding official DSH modules, for example the root of a local DSH install. They do not use your DSH profile.

```sh
node test/dsh-probe.mjs /path/to/dsh
node test/scope-probe.mjs /path/to/dsh
node test/market-probe.mjs /path/to/dsh market.json
```

The command probe runs the installed command registry and LLM runtime with an offline adapter. It checks the hashes of 16 requests, the report, the one-use confirmation and unloading. The separate scope probe covers registry isolation and file integrity. The market probe checks the published index using the DSH validator and verifies the installation target. Use the market probe on the default branch after the first release is pinned.

## Submitting a change

Please include the DSH and Node versions you tested. For a behavior change, add a synthetic failing case and its expected result. For a UI change, include a screenshot from a clean workspace. Keep the browser report offline, and never introduce a model call at install, preview or replay time.

## Release artifacts

The Git tag is the source for the install target. Check packaged contents with `npm pack --dry-run --ignore-scripts`. Once a release commit has a matching local version tag, `node scripts/market-index.mjs` prints the single-plugin index pinned to that commit. Validate and commit that index separately on the default branch so it can reference an immutable source revision.
