import { DAY, HOUR, MINUTE, isDate, parseFriendly, parseIso } from './duration.js';
import { effective, toolById } from './tools.js';

// Reads one config file as text and says how long each setting really waits.
// Line based on purpose: people paste fragments, and a fragment is not valid
// TOML, YAML or JSON. Pure functions, no DOM.

const number = value => (/^\d+(\.\d+)?$/.test(value) ? Number(value) : null);
const times = unit => value => (number(value) === null ? null : number(value) * unit);

/** How each tool reads the value it is given. null means it would reject it. */
const READ = {
  npm: times(DAY),
  pnpm: times(MINUTE),
  yarn: v => (number(v) !== null ? number(v) * MINUTE : /^[\d.]+(ms|[smhdw])$/.test(v) ? (v.endsWith('ms') ? parseFloat(v) / 1000 : parseFriendly(v)) : null),
  bun: v => number(v) ?? parseFriendly(v),
  deno: v => (number(v) !== null ? number(v) * MINUTE : parseIso(v)),
  uv: v => (number(v) !== null ? null : parseFriendly(v) ?? parseIso(v)),
  pip: v => (/^P\d+D$/.test(v) ? parseIso(v) : null),
  poetry: v => (/^\d+$/.test(v) ? Number(v) * DAY : null),
  pdm: v => (/^\d+[dhw]$/.test(v) ? parseFriendly(v) : null),
  cargo: v => (v === '0' ? 0 : /^\d+ months?$/.test(v) ? parseInt(v, 10) * 30 * DAY
    : /^\d+ (second|minute|hour|day|week)s?$/.test(v) ? parseFriendly(v) : null),
  bundler: v => (/^\d+$/.test(v) ? Number(v) * DAY : null),
  composer: v => (/^\d+$/.test(v) ? Number(v)
    : /^\d+ (second|minute|hour|day|week)s?$/.test(v) ? parseFriendly(v) : null),
  nuget: v => (/^\d+$/.test(v) ? Number(v) * HOUR : null),
  renovate: v => (number(v) !== null ? null : parseFriendly(v)),
  dependabot: v => (/^\d+$/.test(v) ? Number(v) * DAY : null),
};

/** Tools that accept a fixed date, which stops protecting as it ages. */
const DATES = new Set(['uv', 'pip', 'pdm', 'deno']);

const ENV = {
  NPM_CONFIG_MIN_RELEASE_AGE: 'npm', PIP_UPLOADED_PRIOR_TO: 'pip', UV_EXCLUDE_NEWER: 'uv',
  POETRY_SOLVER_MIN_RELEASE_AGE: 'poetry', CARGO_REGISTRY_GLOBAL_MIN_PUBLISH_AGE: 'cargo',
  BUNDLE_COOLDOWN: 'bundler', COMPOSER_POLICY_COOLDOWN_PERIOD: 'composer',
};

const FILES = [
  [/(^|\/)\.npmrc$/, 'npm'], [/pnpm-workspace\.ya?ml$/, 'pnpm'], [/\.yarnrc\.yml$/, 'yarn'],
  [/bunfig\.toml$/, 'bun'], [/deno\.jsonc?$/, 'deno'], [/(^|\/)uv\.toml$/, 'uv'],
  [/pip\.(conf|ini)$/, 'pip'], [/poetry\.toml$/, 'poetry'], [/(^|\/)Gemfile$/, 'bundler'],
  [/composer\.json$/, 'composer'], [/nuget\.config$/i, 'nuget'],
  [/renovate\.json5?$|\.renovaterc(\.json5?)?$/, 'renovate'], [/dependabot\.ya?ml$/, 'dependabot'],
  [/\.cargo\/config(\.toml)?$/, 'cargo'],
];

export const toolForFile = name => FILES.find(([pattern]) => pattern.test(name))?.[1] ?? null;

/** Drop a trailing comment and the quotes, keeping a # that is inside quotes. */
function clean(raw) {
  const quoted = /^\s*(["'])(.*?)\1/.exec(raw);
  if (quoted) return quoted[2].trim();
  return raw.replace(/\s+(#|;|\/\/).*$/, '').replace(/[,}\s]+$/, '').trim();
}

/** Which tool owns this key, given its spelling and the section it sits in. */
function owner(key, sep, section, quotedKey, value) {
  switch (key) {
    case 'min-release-age':
      return section === 'solver' || section.startsWith('tool.poetry') ? 'poetry' : 'npm';
    case 'minimum-release-age': return 'pnpm';
    case 'minimumReleaseAge':
      if (sep === '=') return 'bun';
      // YAML for pnpm and JSON for Renovate share the name. Only Renovate quotes the key.
      return quotedKey || number(value) === null ? 'renovate' : 'pnpm';
    case 'npmMinimalAgeGate': return 'yarn';
    case 'exclude-newer':
      if (section.startsWith('tool.pdm')) return 'pdm';
      return ['', 'tool.uv', 'pip'].includes(section) ? 'uv' : null;
    case 'uploaded-prior-to': return 'pip';
    case 'global-min-publish-age': return 'cargo';
    default: return ENV[key] ?? null;
  }
}

const LINE = /^\s*(?:export\s+|ENV\s+)?(["']?)([A-Za-z][\w-]*)\1\s*([:=])\s*(.+?)\s*$/;

function readLines(lines) {
  const found = [];
  let section = '';
  lines.forEach((line, i) => {
    if (/^\s*(#|;|\/\/)/.test(line)) return;
    const head = /^\s*\[+\s*([^\]]+?)\s*\]+\s*(#.*)?$/.exec(line);
    if (head) { section = head[1]; return; }
    const m = LINE.exec(line);
    if (!m) return;
    const value = clean(m[4]);
    const tool = owner(m[2], m[3], section, Boolean(m[1]), value);
    if (tool) found.push({ tool, key: m[2], raw: value, line: i + 1, section });
  });
  return found;
}

/** JSON and XML settings that can span lines, or sit several to a line. */
function readBlocks(text, lines) {
  const found = [];
  const add = (tool, key, raw, index) =>
    found.push({ tool, key, raw, line: text.slice(0, index).split('\n').length, section: '' });
  // Deno: a plain value, or { "age": ... } when packages are exempt.
  for (const m of text.matchAll(/["']?minimumDependencyAge["']?\s*:\s*(?:\{[^}]*?["']?age["']?\s*:\s*)?(?:"([^"]*)"|'([^']*)'|([^"',{}\s]+))/g)) {
    add('deno', 'minimumDependencyAge', m[1] ?? m[2] ?? m[3], m.index);
  }
  for (const m of text.matchAll(/"cooldown"\s*:\s*\{[\s\S]*?"period"\s*:\s*(?:"([^"]*)"|(\d+|null))/g)) {
    add('composer', 'cooldown.period', m[1] ?? m[2], m.index + m[0].lastIndexOf('"period"'));
  }
  // One-line JSON such as {"minimumReleaseAge": "3 days"}, which LINE cannot see.
  for (const m of text.matchAll(/[{,][ \t]*"minimumReleaseAge"\s*:\s*(?:"([^"]*)"|([\w.]+))/g)) {
    add('renovate', 'minimumReleaseAge', m[1] ?? m[2], m.index);
  }
  const visible = text.replace(/<!--[\s\S]*?-->/g, c => c.replace(/[^\n]/g, ' '));
  if (/minPublishAgeHours/i.test(visible)) {
    const sources = /<packageSources>([\s\S]*?)<\/packageSources>/i.exec(visible);
    const from = sources ? sources.index : 0;
    for (const m of (sources ? sources[0] : visible).matchAll(/<add\b[^>]*>/gi)) {
      const name = /\bkey="([^"]*)"/i.exec(m[0])?.[1] ?? 'source';
      add('nuget', name, /minPublishAgeHours="([^"]*)"/i.exec(m[0])?.[1] ?? '0', from + m.index);
    }
  }
  lines.forEach((line, i) => {
    const m = /^\s*source\b.*?\bcooldown:\s*(\S+?)(\s+do)?\s*(#.*)?$/.exec(line);
    if (m) found.push({ tool: 'bundler', key: 'cooldown', raw: clean(m[1]), line: i + 1, section: '' });
  });
  return found;
}

/** One row per ecosystem, because an entry without a cooldown gets the default. */
function readDependabot(lines) {
  const entries = [];
  lines.forEach((line, i) => {
    if (/^\s*#/.test(line)) return;
    const start = /^\s*-?\s*["']?package-ecosystem["']?\s*:\s*(.+)$/.exec(line);
    if (start) { entries.push({ name: clean(start[1]), line: i + 1, values: [] }); return; }
    const day = /^\s*(default-days|semver-(?:major|minor|patch)-days)\s*:\s*(.+)$/.exec(line);
    if (!day) return;
    if (!entries.length) entries.push({ name: '', line: i + 1, values: [] });
    entries.at(-1).values.push({ key: day[1], raw: clean(day[2]), line: i + 1 });
  });
  return entries.flatMap(({ name, line, values }) => {
    const label = key => (name ? `${name}: ${key}` : key);
    const rows = values.map(v => ({ tool: 'dependabot', key: label(v.key), raw: v.raw, line: v.line, section: '' }));
    if (!values.some(v => v.key === 'default-days')) {
      rows.unshift({ tool: 'dependabot', key: label('default-days'), raw: null, line, section: '' });
    }
    return rows;
  });
}

/**
 * Judge one setting against the wait you want.
 * status: ok | longer | short | off | fixed | invalid | ignored | default
 */
function judge(item, target, fileName) {
  const tool = toolById(item.tool);
  const want = effective(tool, target);
  const base = { ...item, want };
  if (item.raw === null) {
    const seconds = tool.fallback.seconds;
    return { ...base, seconds, status: seconds >= want ? 'default' : 'short' };
  }
  if (item.tool === 'poetry' && (item.section.startsWith('tool.poetry') || /pyproject\.toml$/.test(fileName))) {
    return { ...base, seconds: 0, status: 'ignored' };
  }
  if (['null', 'false'].includes(item.raw)) return { ...base, seconds: 0, status: 'off' };
  if (DATES.has(item.tool) && isDate(item.raw)) return { ...base, seconds: null, status: 'fixed' };
  const seconds = READ[item.tool](item.raw);
  if (seconds === null) return { ...base, seconds, status: 'invalid' };
  if (seconds === 0) return { ...base, seconds, status: 'off' };
  // The tell-tale of a unit copied from another tool: a wait nobody would pick.
  const odd = seconds < HOUR || seconds > 180 * DAY;
  return { ...base, seconds, odd, status: seconds < want ? 'short' : seconds > want ? 'longer' : 'ok' };
}

/** @returns {{ rows: object[], tool: string|null }} rows in file order */
export function checkConfig(text, target, fileName = '') {
  const lines = text.split(/\r?\n/);
  const named = toolForFile(fileName);
  const dependabot = named === 'dependabot' || /^\s*-?\s*package-ecosystem\s*:/m.test(text) || /^\s*default-days\s*:/m.test(text);
  const items = dependabot ? readDependabot(lines) : [...readLines(lines), ...readBlocks(text, lines)];
  const seen = new Set();
  const rows = items
    .filter(item => {
      // LINE and the one-line JSON pattern can both match the same setting.
      const id = `${item.tool}:${item.line}:${item.key}:${item.raw}`;
      return !seen.has(id) && seen.add(id);
    })
    .sort((a, b) => a.line - b.line)
    .map(item => judge(item, target, fileName));
  return { rows, tool: rows[0]?.tool ?? named };
}
