import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY, HOUR, MINUTE, compact, describe, iso, parseFriendly, parseIso, wholeDays, words } from '../js/duration.js';
import { GROUPS, TOOLS, effective } from '../js/tools.js';
import { checkConfig, toolForFile } from '../js/checker.js';

const one = (text, target = 7 * DAY, file = '') => {
  const { rows } = checkConfig(text, target, file);
  assert.equal(rows.length, 1, `expected one row, got ${JSON.stringify(rows)}`);
  return rows[0];
};

test('durations parse and print', () => {
  assert.equal(parseFriendly('2 weeks 1 day'), 15 * DAY);
  assert.equal(parseFriendly('12h'), 12 * HOUR);
  assert.equal(parseFriendly('7'), null);
  assert.equal(parseFriendly('3 months'), null);
  assert.equal(parseFriendly('3 constructor'), null);
  assert.equal(parseIso('P7D'), 7 * DAY);
  assert.equal(parseIso('PT72H'), 3 * DAY);
  assert.equal(parseIso('P'), null);
  assert.equal(parseIso('P1M'), null);
  assert.equal(wholeDays(36 * HOUR), 2);
  assert.equal(compact(36 * HOUR), '36h');
  assert.equal(iso(36 * HOUR), 'PT36H');
  assert.equal(words(DAY), '1 day');
  assert.equal(describe(7 * MINUTE), '7 minutes');
  assert.equal(describe(10080), 'about 2.8 hours');
  assert.equal(describe(1440 * DAY), 'about 3.9 years');
});

test('one day is spelled the way each tool documents it', () => {
  const snippet = id => TOOLS.find(t => t.id === id).emit(DAY);
  assert.match(snippet('npm'), /^min-release-age=1$/);
  assert.match(snippet('pnpm'), /^minimumReleaseAge: 1440$/);
  assert.match(snippet('bun'), /minimumReleaseAge = 86400$/);
  assert.match(snippet('nuget'), /minPublishAgeHours="24"/);
  assert.match(snippet('pip'), /uploaded-prior-to = P1D$/);
  assert.match(snippet('deno'), /"P1D"/);
});

for (const tool of TOOLS) {
  for (const seconds of [12 * HOUR, DAY, 36 * HOUR, 3 * DAY, 7 * DAY, 30 * DAY]) {
    test(`${tool.id}: the snippet for ${describe(seconds)} reads back as itself`, () => {
      const row = one(tool.emit(seconds), seconds, tool.file);
      assert.equal(row.tool, tool.id);
      assert.equal(row.seconds, effective(tool, seconds));
      assert.ok(row.seconds >= seconds, 'a snippet never waits less than asked');
      assert.equal(row.status, 'ok');
    });
  }
}

test('the same snippet is recognised without a file name', () => {
  for (const tool of TOOLS) assert.equal(one(tool.emit(7 * DAY)).tool, tool.id, tool.id);
});

test('every tool is in a group and links to https docs', () => {
  for (const tool of TOOLS) {
    assert.ok(GROUPS.some(g => g.id === tool.group), tool.id);
    assert.match(tool.docs, /^https:\/\//);
    assert.equal(toolForFile(tool.file) ?? 'pyproject', tool.file === 'pyproject.toml' ? 'pyproject' : tool.id);
  }
});

test('a unit copied from another tool is flagged', () => {
  const pnpm = one('minimumReleaseAge: 7');
  assert.equal(pnpm.seconds, 7 * MINUTE);
  assert.deepEqual([pnpm.status, pnpm.odd], ['short', true]);
  const bun = one('[install]\nminimumReleaseAge = 10080');
  assert.deepEqual([bun.tool, bun.status, bun.seconds], ['bun', 'short', 10080]);
  const npm = one('min-release-age=10080');
  assert.deepEqual([npm.status, npm.odd], ['longer', true]);
});

test('values a tool would not accept are invalid', () => {
  assert.equal(one('min-release-age=7d').status, 'invalid');
  assert.equal(one('[install]\nuploaded-prior-to = 7 days').status, 'invalid');
  assert.equal(one('[solver]\nmin-release-age = "7d"').status, 'invalid');
  assert.equal(one('[registry]\nglobal-min-publish-age = "7d"').status, 'invalid');
  assert.equal(one('{"minimumDependencyAge": "7 days"}').status, 'invalid');
});

test('fixed dates, zero and null are not waits', () => {
  assert.equal(one('[tool.uv]\nexclude-newer = "2026-08-01T00:00:00Z"').status, 'fixed');
  assert.equal(one('[install]\nuploaded-prior-to = 2026-08-01').status, 'fixed');
  assert.equal(one('min-release-age=0').status, 'off');
  assert.equal(one('{\n  "minimumReleaseAge": null\n}').status, 'off');
});

test('shared key names go to the right tool', () => {
  assert.equal(one('min-release-age = 7').tool, 'npm');
  assert.equal(one('[solver]\nmin-release-age = 7').tool, 'poetry');
  assert.equal(one('[tool.pdm.resolution]\nexclude-newer = "7d"').tool, 'pdm');
  assert.equal(one('[tool.uv]\nexclude-newer = "7d"').tool, 'uv');
  assert.equal(one('minimum-release-age=10080').tool, 'pnpm');
  assert.equal(one('{"minimumReleaseAge": "7 days"}').tool, 'renovate');
  assert.equal(one("minimumReleaseAge: '7 days',").tool, 'renovate');
  assert.equal(checkConfig('[workspace]\nexclude-newer = "7d"', DAY).rows.length, 0);
});

test('comments do not count and trailing comments are dropped', () => {
  assert.equal(checkConfig('# min-release-age=7\n; min-release-age=7', DAY).rows.length, 0);
  assert.equal(one('minimumReleaseAge: 10080 # 7 days').status, 'ok');
  assert.equal(one('[install]\nminimumReleaseAge = 604800 # 7 days').status, 'ok');
  assert.equal(checkConfig('<!-- <add key="a" minPublishAgeHours="72" /> -->', DAY).rows.length, 0);
});

test('Poetry in pyproject.toml is reported as ignored', () => {
  assert.equal(one('[tool.poetry.solver]\nmin-release-age = 7').status, 'ignored');
  assert.equal(one('[solver]\nmin-release-age = 7', 7 * DAY, 'pyproject.toml').status, 'ignored');
});

test('a Dependabot entry without a cooldown shows the default', () => {
  const text = `updates:
  - package-ecosystem: "npm"
    cooldown:
      default-days: 7
      semver-major-days: 14
  - package-ecosystem: pip
    directory: "/"`;
  const { rows } = checkConfig(text, 7 * DAY);
  assert.deepEqual(rows.map(r => [r.key, r.seconds / DAY, r.status]), [
    ['npm: default-days', 7, 'ok'],
    ['npm: semver-major-days', 14, 'longer'],
    ['pip: default-days', 3, 'short'],
  ]);
  assert.equal(checkConfig(text, DAY).rows[2].status, 'default');
});

test('a NuGet source with no age is reported', () => {
  const { rows } = checkConfig(`<packageSources><add key="nuget.org" value="u" minPublishAgeHours="168" />
<add key="Internal" value="v" /></packageSources><x><add key="other" /></x>`, 7 * DAY);
  assert.deepEqual(rows.map(r => [r.key, r.status]), [['nuget.org', 'ok'], ['Internal', 'off']]);
});

test('Deno and Composer object forms are read past their exemptions', () => {
  assert.equal(one('{"minimumDependencyAge": {"exclude": ["npm:@a/b"], "age": "P7D"}}').status, 'ok');
  assert.equal(one('{"config":{"policy":{"cooldown":{"ignore":{"a/*":"ours"},"period":"7 days"}}}}').status, 'ok');
  assert.equal(one('{"minimumDependencyAge": 10080}').status, 'ok');
});

test('environment variables are read', () => {
  assert.equal(one('export UV_EXCLUDE_NEWER="7 days"').status, 'ok');
  assert.equal(one('ENV PIP_UPLOADED_PRIOR_TO=P7D').status, 'ok');
  assert.equal(one('BUNDLE_COOLDOWN: "7"').status, 'ok');
});

test('a file with no setting returns its tool and no rows', () => {
  assert.deepEqual(checkConfig('registry=https://registry.npmjs.org/', DAY, '.npmrc'), { rows: [], tool: 'npm' });
});
