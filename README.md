# Skill Delta

**删掉 SKILL.md 里的某一段，哪些用例会变差？** Skill Delta 是一个非官方的 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 插件，供技能作者在改写、精简或更换模型时做对照实验。

**[打开交互演示](https://lishibin.github.io/dsh-skill-delta/)** · [English](README.en.md) · [下载离线报告](https://github.com/lishibin/dsh-skill-delta/releases/download/v0.1.0/demo.html) · [实验复盘](https://lishibin.github.io/dsh-skill-delta/field-notes.html) · [实测数据](results/flash-1214.json) · [MIT](LICENSE)

从 40% 到 46%，模型会主动写出“提升了 6 个百分点”吗？在这次周报实测中，移除「指标口径」后，模型保留了两个百分比，漏掉了差值。[看两版原文](https://lishibin.github.io/dsh-skill-delta/#s1-conversion)，也可以切换到[丢失的【待认领】标记](https://lishibin.github.io/dsh-skill-delta/#s3-checkout)或[没测到的语气](https://lishibin.github.io/dsh-skill-delta/#s2-checkout)。网页回放 16 条已保存的回答，无需安装或调用模型。

[![30 秒演示，切换三段周报指令并对照原文](docs/walkthrough.gif)](https://lishibin.github.io/dsh-skill-delta/)

**正在维护自己的 Skill？** [下载两次请求的起步包](https://lishibin.github.io/dsh-skill-delta/starter.zip)，按[配置说明](#your-skill)接入。欢迎[反馈一个脱敏用例或使用困难](https://github.com/lishibin/dsh-skill-delta/issues/new?template=trial.yml)。

## 安装

使用已安装的 DSH，在终端执行以下命令。这里使用 `web` profile。如有自定义 `DSH_HOME`，请沿用启动 DSH 时的设置。

```sh
dsh plugin --profile web add github:lishibin/dsh-skill-delta#v0.1.0
```

重启该 profile 并刷新浏览器。插件使用原生 JavaScript，没有第三方运行时依赖，不需要构建或安装脚本。已在 macOS 的 DSH `0.2.2-rc.5` 和 `0.3.0-rc.3` Web 环境验证。

**从界面安装**　已添加 [DSH Open 开放插件市场](https://dshopen.org/zh/plugins/dsh-skill-delta/) 的用户可在「插件 → 发现」搜索 `dsh-skill-delta`。该社区市场提供 v0.1.0 的静态审查记录。

如果只想添加本插件的索引，启用“自定义插件索引”后，在「插件 → 发现 → 添加索引源」粘贴下面的地址，再选择 Skill Delta。这是本项目维护的单插件索引，版本固定到 Git 提交。请先核对来源。

```text
https://raw.githubusercontent.com/lishibin/dsh-skill-delta/main/market.json
```

**从本地包安装**　从 [GitHub Releases](https://github.com/lishibin/dsh-skill-delta/releases/tag/v0.1.0) 下载 `.tgz` 及校验文件。进入下载目录后运行 `dsh plugin --profile web add ./dsh-skill-delta-0.1.0.tgz`。任选一种安装方式即可。

## 先体验，不用模型额度

![在 DSH Web 侧栏中逐项对照周报技能输出](docs/panel.png)

- 点击侧栏的 **Skill Delta**，在「实测对照」切换段落和用例。侧栏未固定时从「更多」进入。「实验计划」可以读取本地 Markdown、选择段落、估算请求数并导出计划。页面使用内置实测数据，不读取对话。
- 或在已有工作区的会话中键入 `/`，从菜单选择 `skill-delta`，再输入 `sample` 并发送。命令被识别后会作为独立的指令标记显示。如遇到空白工作区，请先选择一个工作区。
- 只有带确认编号的 `run` 会请求模型。侧栏显示的是内置周报样例，自定义实验结果由命令返回。

| DSH 命令 | 用途 |
| --- | --- |
| `/skill-delta sample` | 离线回放内置周报实验，重新评分 |
| `/skill-delta show conversion 1` | 对照用例 `conversion` 的完整版与去掉第 1 段的回答，显示缺项 |
| `/skill-delta` 或 `/skill-delta plan` | 预览当前配置、段落覆盖、模型、请求数和计划编号 |
| `/skill-delta run <计划编号>` | 对确认过的文件调用模型，可能产生费用 |
| `/skill-delta last` | 重新查看该会话最近一次完整实验或样例的摘要 |
| `/skill-delta show <用例 ID> <段号或 none> [轮次]` | 查看该次实验的原文对，轮次默认 1 |

![通过 DSH 的斜杠命令检查一对模型输出](docs/pair.png)

<a id="your-skill"></a>
## 测自己的 Skill

1. 解压[起步包](https://lishibin.github.io/dsh-skill-delta/starter.zip)即可得到下方最小实验的 `SKILL.md` 和 `cases.json`。请使用同时包含这两个文件的目录。也可以复制 [example](example) 复现完整的 16 次请求实验。只使用允许发给所选模型的脱敏数据。
2. 按下方格式设置模型、检查规则和段落序号。段落按二级标题从 1 编号。选择语义独立、移除后仍可安全执行的段落。
3. 在已安装插件的 profile 的 `cordis.patch.yml` 中合并以下配置项。也可以把以下几行单独保存成 `skill-delta.local.yml`，使用 `dsh --profile web --patch ./skill-delta.local.yml` 临时启动。请替换成你的绝对路径。

```yaml
- id: skill-delta
  config:
    directory: "/absolute/path/to/my-fixture"
    # 可选，使用侧栏导出的计划
    # planFile: "/absolute/path/to/skill-delta-plan.json"
```

4. 启动后用 `/skill-delta plan` 查看预算。检查模型和文件里所有会对外发送的内容，在同一会话中按提示确认。更改文件后需重新预览。编号 10 分钟内有效，只能使用一次。
5. 通过 `last` 和 `show` 逐条判断变化。模型失败、中断或输出截断会停止后续请求。完成后可调整草稿，用另一批未调试过的输入复测。

### 一个最小实验

把下面的正文写入 `SKILL.md`。插件忽略开头的 YAML 元数据，保留第一个二级标题前的导言。

```markdown
把记录整理为一句工作周报，保留关键事实。

## 待认领标记

记录没有负责人时，在句末加上【待认领】。
```

将下面的配置写入同目录的 `cases.json`。可改成自己的 DSH 模型目录里已配置的路由。无需在文件内填写密钥。

```json
{
  "model": {
    "provider": "deepseek-account",
    "model": "deepseek-flash",
    "reasoningEffort": "high",
    "maxTokens": 1024
  },
  "sections": [1],
  "repeats": 1,
  "noSkill": false,
  "maxCalls": 2,
  "cases": [
    {
      "id": "checkout",
      "input": "付款页已完成联调，负责人暂缺。",
      "all": ["付款页", "联调", "【待认领】"],
      "covers": [1]
    }
  ]
}
```

这个实验只需要两次请求。用 `/skill-delta show checkout 1` 查看差异。

### 评分与预算

- `all` 全部包含，`any` 至少包含一项，`none` 全部不含。各项同时满足才通过。检查使用 NFKC 归一化，忽略空格和大小写，不执行自定义代码。文字匹配不等同于语义、事实或文风判断。
- `covers` 表示作者认为该用例针对哪些段落。缺少针对性用例时，报告会标注缺口。总分持平时也会分别列出退步和改善的用例。
- 请求数 = 用例数 × 重复轮数 ×（1 个完整版 + 候选段落数 + 可选无技能组）。完整版在同轮复用，组别顺序轮换。开启 `noSkill` 时，无技能组只发用户输入，适合本身已说明任务的用例。
- 一批最多 200 次，最多重复 5 轮。每次输出由 `maxTokens` 限定，费用还取决于输入量和提供方。遇错不自动重试，已发出的请求可能计费。可选计划文件会校验技能指纹及用例数，覆盖段落选择、重复轮数和无技能开关。实际预算取两个文件中较低的上限。
- 每个输入文件最多 512 KiB，最多 100 个二级标题。解析器识别常规 Markdown 二级标题、YAML 前置块和围栏代码块，未实现完整 CommonMark。权限、隐私和动作确认等关键词命中后会锁定对应段落。筛查可能漏判，请手动确认。

## 数据边界

真实实验通过 DSH 的 `ctx.llm` 调用配置的模型。每次发送规范化的技能正文和单条用例，分别置于系统提示与用户消息中。插件不附加既有对话、判分规则、其他技能或工具，不执行技能脚本，不改写源文件。没有评估技能触发率、工具调用和完整 Agent 工作流。

插件保留当前 Agent 最近一次完整实验的内存结果。运行样例会替换它。DSH 会保存命令结算文本，包括计划中的标题、摘要里的用例编号和主动 `show` 查看过的原文。请同时考虑宿主和所选模型服务各自的数据记录策略。离线计划仅导出文件指纹、段号与预算设置，不包含文件名、标题或正文。

## 实测与复现

2026 年 12 月 16 日，用 DSH 的 DeepSeek-V4.1-Flash High（角标 1214）跑了 4 条合成记录，每个版本各一轮。共 16 次请求、3,503 tokens。完整要求通过 4/4，去掉“指标口径”或“待认领标记”分别通过 2/4。去掉“行文语气”仍通过 4/4，但没有用例评价语气，无法判断该段是否应删。

方法受到 [Agentic Skill Attribution via Causal Graph Discovery](https://arxiv.org/abs/2612.15898) 启发。本项目做逐段移除对照，没有训练论文里的因果图。单轮结果可能受采样和段落依赖影响。请勿将样例分数推广到自己的技能。

从源码目录按下列方式复核，不需要安装 npm 依赖。

```sh
node cli.mjs verify
node cli.mjs plan
node --test test/*.test.mjs
node scripts/build-demo.mjs --check
```

`verify` 核对输入指纹、请求投影、顺序与本地评分。它不独立认证服务端响应。更多细节见[贡献说明](CONTRIBUTING.md)。

卸载时先移除自行添加的配置覆盖，再执行 `dsh plugin --profile web remove dsh-skill-delta`，重启对应 profile。项目由社区独立维护，遵循 [MIT 许可证](LICENSE)。
