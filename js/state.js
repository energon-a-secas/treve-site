import { UNITS } from './duration.js';
import { createStore } from './neorgon-persist.js';
import { TOOLS } from './tools.js';

const preferences = createStore({ key: 'treve-site:preferences', version: 1 });
const DEFAULTS = { amount: 7, unit: 'd', tools: ['npm', 'pnpm', 'pip', 'dependabot'] };

// `text` and `files` are the visitor's configs. They stay in memory only:
// never saved, and never put in the link.
export const state = { ...DEFAULTS, view: 'write', text: '', files: [] };

export const waitSeconds = s => s.amount * UNITS[s.unit];

export function parseWait(text) {
  const m = /^(\d{1,3})([hdw])$/.exec(text ?? '');
  return m && Number(m[1]) > 0 ? { amount: Number(m[1]), unit: m[2] } : null;
}

// Kept in catalogue order, so a link reads the same however tools were picked.
export const knownTools = ids => TOOLS.map(t => t.id).filter(id => ids.includes(id));

/** A link wins over what this browser remembers, field by field. */
export function loadSaved(s, hash = location.hash) {
  const saved = preferences.load({});
  if (typeof saved?.wait === 'string') Object.assign(s, parseWait(saved.wait));
  if (Array.isArray(saved?.tools)) s.tools = knownTools(saved.tools);
  readHash(s, hash);
}

export function readHash(s, hash) {
  const link = new URLSearchParams(hash.replace(/^#/, ''));
  Object.assign(s, parseWait(link.get('wait')));
  if (link.has('tools')) s.tools = knownTools(link.get('tools').split(','));
  if (link.has('view')) s.view = link.get('view') === 'check' ? 'check' : 'write';
}

export function toHash(s) {
  return `#wait=${s.amount}${s.unit}&tools=${s.tools.join(',')}${s.view === 'check' ? '&view=check' : ''}`;
}

export function save(s) {
  return preferences.save({ wait: `${s.amount}${s.unit}`, tools: s.tools });
}
