import { DAY, HOUR, MINUTE, compact, iso, wholeDays, words } from './duration.js';

// One entry per tool. `checked` is the day its settings were read in the linked
// official docs; update it only after reading them again. `days: true` marks a
// tool that takes whole days only, so shorter waits round up.

export const CHECKED = '2026-12-28';

export const GROUPS = [
  { id: 'js', label: 'JavaScript' },
  { id: 'python', label: 'Python' },
  { id: 'other', label: 'Rust, Ruby, PHP, .NET' },
  { id: 'bots', label: 'Update bots' },
];

export const TOOLS = [
  {
    id: 'npm', name: 'npm', group: 'js', file: '.npmrc', unit: 'days', since: '11.10.0', days: true,
    docs: 'https://docs.npmjs.com/cli/v11/using-npm/config#min-release-age',
    emit: s => `min-release-age=${wholeDays(s)}`,
    exempt: { since: '11.17.0', code: 'min-release-age-exclude[]=@your-org/*' },
    misses: 'It also holds back security fixes: npm audit fix keeps the vulnerable version and exits with an error when the fix is too new.',
  },
  {
    id: 'pnpm', name: 'pnpm', group: 'js', file: 'pnpm-workspace.yaml', unit: 'minutes', since: '10.16.0',
    fallback: { seconds: DAY, text: 'pnpm 11 and later wait 1 day by default' },
    docs: 'https://pnpm.io/settings/dependency-resolution#minimumreleaseage',
    emit: s => `minimumReleaseAge: ${s / MINUTE}`,
    exempt: { code: "minimumReleaseAgeExclude:\n  - '@your-org/*'" },
    misses: 'A package whose registry gives no publish time is installed with a warning, unless you set minimumReleaseAgeIgnoreMissingTime to false.',
  },
  {
    id: 'yarn', name: 'Yarn', group: 'js', file: '.yarnrc.yml', unit: 'a duration, or minutes as a bare number', since: '4.10.0',
    fallback: { seconds: DAY, text: 'Recent Yarn 4 releases wait 1 day by default' },
    docs: 'https://yarnpkg.com/configuration/yarnrc#npmMinimalAgeGate',
    emit: s => `npmMinimalAgeGate: "${compact(s)}"`,
    exempt: { code: 'npmPreapprovedPackages:\n  - "@your-org/*"' },
    misses: 'Yarn 1 ignores this setting. It does not read .yarnrc.yml at all.',
  },
  {
    id: 'bun', name: 'Bun', group: 'js', file: 'bunfig.toml', unit: 'seconds', since: '1.3',
    docs: 'https://bun.com/docs/pm/cli/install#minimum-release-age',
    emit: s => `[install]\nminimumReleaseAge = ${s}`,
    exempt: { code: 'minimumReleaseAgeExcludes = ["your-package"]' },
    misses: 'Versions already in bun.lock stay, and asking for an exact version skips the check. So does a version with no publish time.',
  },
  {
    id: 'deno', name: 'Deno', group: 'js', file: 'deno.json', unit: 'an ISO 8601 duration, or minutes as a bare number', since: '2.6',
    fallback: { seconds: DAY, text: 'Deno 2.9 and later wait 24 hours by default' },
    docs: 'https://docs.deno.com/runtime/packages/supply_chain/#minimum-dependency-age',
    emit: s => `{\n  "minimumDependencyAge": "${iso(s)}"\n}`,
    exempt: { code: s => `"minimumDependencyAge": {\n  "age": "${iso(s)}",\n  "exclude": ["npm:@your-org/cli"]\n}` },
    misses: 'It covers npm and JSR packages.',
  },
  {
    id: 'uv', name: 'uv', group: 'python', file: 'pyproject.toml', unit: 'a duration', since: '0.9.17',
    docs: 'https://docs.astral.sh/uv/reference/settings/#exclude-newer',
    emit: s => `[tool.uv]\nexclude-newer = "${words(s)}"`,
    exempt: { code: 'exclude-newer-package = { your-package = false }' },
    misses: 'uv compares the upload time of each file, not the release date of the version. In uv.toml, leave out the [tool.uv] line.',
  },
  {
    id: 'pip', name: 'pip', group: 'python', file: 'pip.conf', unit: 'whole days, written P7D', since: '26.1', days: true,
    docs: 'https://pip.pypa.io/en/stable/cli/pip_install/#cmdoption-uploaded-prior-to',
    emit: s => `[install]\nuploaded-prior-to = P${wholeDays(s)}D`,
    misses: 'It only works with an index that provides upload times. pip 26.0 accepts a fixed date but not a duration.',
  },
  {
    id: 'poetry', name: 'Poetry', group: 'python', file: 'poetry.toml', unit: 'days', since: '2.4.0', days: true,
    docs: 'https://python-poetry.org/docs/configuration/#solvermin-release-age',
    emit: s => `[solver]\nmin-release-age = ${wholeDays(s)}`,
    exempt: { code: 'min-release-age-exclude = ["your-package"]' },
    misses: 'A source that gives no upload times is not filtered.',
  },
  {
    id: 'pdm', name: 'PDM', group: 'python', file: 'pyproject.toml', unit: 'a duration', since: '2.26.9',
    docs: 'https://pdm-project.org/latest/usage/lockfile/',
    emit: s => `[tool.pdm.resolution]\nexclude-newer = "${compact(s)}"`,
    exempt: { since: '2.29.1', code: '[tool.pdm.resolution.exclude-newer-override]\nyour-package = false' },
    misses: 'If the index gives no upload time for a file, PDM treats that file as unavailable.',
  },
  {
    id: 'cargo', name: 'Cargo', group: 'other', file: '.cargo/config.toml', unit: 'a duration', since: '1.100',
    docs: 'https://doc.rust-lang.org/stable/cargo/reference/config.html#registryglobal-min-publish-age',
    emit: s => `[registry]\nglobal-min-publish-age = "${words(s)}"`,
    misses: 'Versions already in Cargo.lock stay, and a version with no publish time is not held back.',
  },
  {
    id: 'bundler', name: 'Bundler', group: 'other', file: 'Gemfile', unit: 'whole days', since: '4.0.13', days: true,
    docs: 'https://guides.rubygems.org/command-reference/bundle-config/',
    emit: s => `source "https://rubygems.org", cooldown: ${wholeDays(s)}`,
    exempt: { label: 'Exempt a private source', code: 'source "https://gems.your-org.example", cooldown: 0' },
    misses: 'It applies per source. A cooldown in bundle config or on the command line overrides the Gemfile.',
  },
  {
    id: 'composer', name: 'Composer', group: 'other', file: 'composer.json', unit: 'a duration, or seconds as a bare number', since: '2.11.0',
    docs: 'https://getcomposer.org/doc/06-config.md#cooldown',
    emit: s => `{\n  "config": {\n    "policy": {\n      "cooldown": {\n        "period": "${words(s)}"\n      }\n    }\n  }\n}`,
    exempt: { code: '"ignore": {\n  "your-org/*": "Our own packages"\n}' },
    misses: 'Dev versions such as dev-main are never held back. A repository that gives no publish time makes the command fail.',
  },
  {
    id: 'nuget', name: 'NuGet', group: 'other', file: 'nuget.config', unit: 'whole hours', since: '8.0',
    docs: 'https://learn.microsoft.com/en-us/nuget/consume-packages/minimum-package-publish-age',
    emit: s => `<configuration>\n  <packageSources>\n    <add key="nuget.org"\n         value="https://api.nuget.org/v3/index.json"\n         minPublishAgeHours="${Math.ceil(s / HOUR)}" />\n  </packageSources>\n</configuration>`,
    exempt: { code: '<minPublishAgeExceptions>\n  <package pattern="YourOrg.*" />\n</minPublishAgeExceptions>' },
    misses: 'Ordinary restore does not check ages, and that includes indirect dependencies. Set the attribute on every source.',
  },
  {
    id: 'renovate', name: 'Renovate', group: 'bots', file: 'renovate.json', unit: 'a duration',
    docs: 'https://docs.renovatebot.com/configuration-options/#minimumreleaseage',
    emit: s => `{\n  "minimumReleaseAge": "${words(s)}"\n}`,
    exempt: { code: '"packageRules": [{\n  "matchPackageNames": ["@your-org/**"],\n  "minimumReleaseAge": null\n}]' },
    misses: 'It does not cover indirect dependencies, so set the wait in the package manager too. Security updates are not delayed.',
  },
  {
    id: 'dependabot', name: 'Dependabot', group: 'bots', file: '.github/dependabot.yml', unit: 'days', days: true,
    fallback: { seconds: 3 * DAY, text: 'Dependabot on GitHub.com waits 3 days by default' },
    docs: 'https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#cooldown-',
    emit: s => `version: 2\nupdates:\n  - package-ecosystem: "npm" # one entry per ecosystem\n    directory: "/"\n    schedule:\n      interval: "weekly"\n    cooldown:\n      default-days: ${wholeDays(s)}`,
    exempt: { code: 'exclude:\n  - "@your-org/*"' },
    misses: 'It delays version updates only. Security updates still open straight away.',
  },
];

export const toolById = id => TOOLS.find(tool => tool.id === id);

/** The wait a tool will really apply once whole-day rounding is done. */
export function effective(tool, seconds) {
  return tool.days ? wholeDays(seconds) * DAY : seconds;
}
