# Skill Delta

An unofficial [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) plugin for a question that comes up when editing a skill. **Which cases stop passing if I remove this section of SKILL.md?**

**[Try the interactive replay](https://lishibin.github.io/dsh-skill-delta/?lang=en)** · [中文](README.md) · [Offline example](https://github.com/lishibin/dsh-skill-delta/releases/download/v0.1.0/demo.html) · [Captured results](results/flash-1214.json) · [MIT](LICENSE)

Trial conversion rose from 40% to 46%. Would the model report the six-point increase? In one run, omitting the calculation rule left both percentages intact but lost the difference. [Inspect the pair](https://lishibin.github.io/dsh-skill-delta/?lang=en#s1-conversion), [check the missing owner tag](https://lishibin.github.io/dsh-skill-delta/?lang=en#s3-checkout), or [see why tone went untested](https://lishibin.github.io/dsh-skill-delta/?lang=en#s2-checkout). The replay includes English translations of the recorded Chinese answers. It needs no installation or API key.

[![30-second walkthrough of three rule comparisons in the Chinese replay](docs/walkthrough.gif)](https://lishibin.github.io/dsh-skill-delta/?lang=en)

The baseline and each variation receive the same cases, one fresh request at a time. Each variation omits one Markdown section in memory. Local checks identify the cases that regressed or improved, including cases whose changes cancel each other out in the total. The original skill stays intact. The installed plugin uses Chinese for commands and reports.

**Maintaining a skill?** [Download the two-request starter](https://lishibin.github.io/dsh-skill-delta/starter.zip), follow the [setup instructions](#use-your-own-skill) and [report a redacted case or setup issue](https://github.com/lishibin/dsh-skill-delta/issues/new?template=trial.yml).

## Install

Use the same profile and `DSH_HOME` as your Web app, restart the profile and refresh your browser. The package ships ready-to-run JavaScript with no install scripts or third-party runtime dependencies.

```sh
dsh plugin --profile web add github:lishibin/dsh-skill-delta#v0.1.0
```

If you already use the [DSH Open community market](https://dshopen.org/plugins/dsh-skill-delta/), search for `dsh-skill-delta` in plugin discovery. The listing includes the market's static review of v0.1.0.

Alternatively, install a local [release archive](https://github.com/lishibin/dsh-skill-delta/releases/tag/v0.1.0) using `dsh plugin --profile web add ./dsh-skill-delta-0.1.0.tgz`. DSH versions with custom plugin discovery can also use [the project's single-plugin index](https://raw.githubusercontent.com/lishibin/dsh-skill-delta/main/market.json) which pins an exact commit. Check the source before installing. Tested in DSH Web 0.2.2-rc.5 and 0.3.0-rc.3 on macOS.

## Try it offline

![A weekly report skill tested in DSH Web](docs/panel.png)

Click **Skill Delta** in the sidebar or under More. Compare the recorded answers, then open the second tab to plan a run with a local Markdown file. The planner exports only a SHA-256 digest, section numbers and budget options. It does not run an experiment. The sidebar report uses the bundled example. Your own run results appear in the command UI.

In an active workspace, type `/`, select `skill-delta` from the menu and enter the arguments. Check that DSH recognizes the command before submitting.

| Command | Action |
| --- | --- |
| `/skill-delta sample` | Regrade the public example without using the model |
| `/skill-delta show conversion 1` | Show both answers and failed checks for the first omitted section |
| `/skill-delta plan` | Preview the route, request count, cases per section and plan ID |
| `/skill-delta run <id>` | Use the configured model for this plan. This can incur charges. |
| `/skill-delta last` | Recall the last completed report for this agent |
| `/skill-delta show <case-id> <section-number-or-none> [round]` | Inspect a pair. Round numbers start at 1. |

## Use your own skill

Unzip the [two-request starter](https://lishibin.github.io/dsh-skill-delta/starter.zip) for a single input and a single rule. Use the folder containing both files below. The [full fixture](example) schedules 16 requests. In a trusted local directory, put your text-only `SKILL.md` next to `cases.json`. Each file is limited to 512 KiB. Keep secrets and confidential content out. Specify an existing DSH provider, model, optional reasoning effort and output limit. Do not put credentials in these files.

Add this override to your installed profile's `cordis.patch.yml`, or save it as a separate file and start with `dsh --profile web --patch ./skill-delta.local.yml`. Replace the paths with your own absolute paths.

```yaml
- id: skill-delta
  config:
    directory: "/absolute/path/to/my-fixture"
    # Optional JSON exported by the planner
    # planFile: "/absolute/path/to/skill-delta-plan.json"
```

For the starter, run `/skill-delta plan` in the DSH command menu. Check that you see two requests. If you choose to send the skill text and input to the model, use `/skill-delta run <id>` with that plan ID. This may incur charges. Inspect the result with `/skill-delta show checkout 1`.

- Select `##` sections by one-based number. The preamble stays in place. Basic front matter and fenced code blocks are recognized. A keyword filter locks some sensitive sections. Review every omission yourself.
- A case has `id`, `input`, one or more literal checks and an optional `covers` list of targeted section numbers. Use `all` for required phrases, `any` for alternatives and `none` for forbidden text. All check groups must pass. The matcher normalizes Unicode, ignores whitespace and lowercases text. It does not measure meaning or tone.
- Requests equal cases × repeats × (one baseline + selected sections + optional no-skill control). The optional control only sends the user input. Each run is capped at 200 calls and five rounds. A planner file can lower the budget in `cases.json`. It cannot increase it.
- Verify the plan in the same agent before running. The ID expires after ten minutes and can be used once. Editing an input invalidates it. Errors, truncation and cancellation stop the run. The plugin does not retry. A request already sent may still incur charges.
- Live calls use DSH's configured model service. Each request has the normalized skill body as the system prompt and a single user input. The plugin does not send chat history, checks or tool definitions, or execute skill scripts. DSH records command output, including case IDs, selected headings and answers you choose to display. The most recent completed run or replay is kept in agent-scoped memory. Check the host and model provider's own retention policies.

## Interpreting the sample

Four synthetic records, one round, four configurations. The December 16, 2026 run used DeepSeek-V4.1-Flash High (1214) and consumed 3,503 tokens across 16 requests. Removing the percentage-point rule or the unassigned-owner marker reduced the pass count from four to two. Omitting the tone section left the pass count unchanged. No check targeted tone.

This is a text-only, leave-one-section-out comparison inspired by [Agentic Skill Attribution via Causal Graph Discovery](https://arxiv.org/abs/2612.15898). It does not train a causal model, test skill routing, or evaluate a full agent workflow. Single runs can vary. Repeat the comparison on held-out cases before editing a skill.

See [contributing](CONTRIBUTING.md) for offline checks. Remove your local override before uninstalling with `dsh plugin --profile web remove dsh-skill-delta`, then restart that profile.
