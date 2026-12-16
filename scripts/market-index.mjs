// Run at the repository root after tagging a tested release. Only a local
// version tag is read. The index pins the underlying commit for installation.
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'

const pkg = JSON.parse(await readFile('package.json', 'utf8'))
const tag = 'v' + pkg.version
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const commit = git('rev-parse', '--verify', tag + '^{commit}')
const stamp = Number(git('show', '-s', '--format=%ct', commit))
const released = JSON.parse(git('show', commit + ':package.json'))
if (released.name !== pkg.name || released.version !== pkg.version)
  throw Error('Tag does not match package version')
const url = released.repository.url.replace(/^git\+/, '').replace(/\.git$/, '')
const icon = git('show', commit + ':icon.svg')
const plugin = {
  name: released.name,
  title: 'Skill Delta',
  description: {
    en: 'Compare SKILL.md sections on the same cases. Replay a saved run locally or review a budget before model calls.',
    zh: '用同一批用例逐段比较 SKILL.md。可离线回放实测，也可核对预算后运行自己的用例。',
  },
  author: released.author,
  icon: 'data:image/svg+xml;base64,' + Buffer.from(icon).toString('base64'),
  homepage: url,
  repository: { url },
  versions: [
    {
      version: released.version,
      publishTimestamp: stamp,
      source: { type: 'git', url, commit },
      engines: { dsh: released.engines.dsh },
    },
  ],
}
console.log(
  JSON.stringify(
    {
      format: 1,
      title: { en: 'Skill Delta · Community plugin', zh: 'Skill Delta · 非官方插件' },
      plugins: [plugin],
    },
    null,
    2,
  ),
)
