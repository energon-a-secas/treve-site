import { DAY, HOUR, MINUTE, describe } from './duration.js';
import { checkConfig } from './checker.js';
import { waitSeconds } from './state.js';
import { CHECKED, GROUPS, TOOLS, effective, toolById } from './tools.js';
import { $, escHtml } from './utils.js';

const codeBlock = (code, label) => `<div class="code"><pre tabindex="0" aria-label="${escHtml(label)}"><code>${escHtml(code)}</code></pre>
  <button class="btn btn--sm" type="button" data-copy aria-label="Copy ${escHtml(label)}">Copy</button></div>`;

const checkedOn = new Date(`${CHECKED}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** Built once: replacing these inputs would drop keyboard focus. */
export function renderPicker(s) {
  $('toolPicker').innerHTML = GROUPS.map(g => `<fieldset class="picker"><legend>${escHtml(g.label)}</legend><div class="picker__row">${
    TOOLS.filter(t => t.group === g.id).map(t => `<label class="pick"><input type="checkbox" name="tool" value="${t.id}"${
      s.tools.includes(t.id) ? ' checked' : ''}><span>${escHtml(t.name)}</span></label>`).join('')}</div></fieldset>`).join('');
}

export function renderControls(s) {
  const amount = $('amount');
  if (document.activeElement !== amount) amount.value = s.amount;
  $('unit').value = s.unit;
  const seconds = waitSeconds(s);
  for (const button of $('presets').children) {
    const [, n, unit] = /(\d+)(\w)/.exec(button.dataset.wait);
    button.setAttribute('aria-pressed', String(waitSeconds({ amount: Number(n), unit }) === seconds));
  }
  for (const input of $('toolPicker').querySelectorAll('input')) input.checked = s.tools.includes(input.value);
  $('equals').innerHTML = [['Hours', HOUR], ['Minutes', MINUTE], ['Seconds', 1]]
    .map(([name, size]) => `<dt>${name}</dt><dd>${(seconds / size).toLocaleString('en-US')}</dd>`).join('');
}

function snippet(tool, seconds) {
  const real = effective(tool, seconds);
  const notes = [];
  if (real !== seconds) notes.push(`<p><strong>${escHtml(tool.name)} takes whole days, so this rounds up to ${describe(real)}.</strong></p>`);
  if (tool.fallback) notes.push(`<p>${escHtml(tool.fallback.text)}.</p>`);
  const exempt = tool.exempt;
  const code = exempt && (typeof exempt.code === 'function' ? exempt.code(seconds) : exempt.code);
  const label = exempt?.label ?? 'Exempt your own packages';
  return `<article class="entry"><div class="entry__head"><h2>${escHtml(tool.name)}</h2><code>${escHtml(tool.file)}</code></div>
    ${codeBlock(tool.emit(seconds), `${tool.name} setting`)}
    ${notes.join('')}
    <p>${escHtml(tool.misses)}</p>
    ${exempt ? `<details><summary>${escHtml(label)}</summary>${exempt.since ? `<p>Needs ${escHtml(tool.name)} ${exempt.since} or later.</p>` : ''}${codeBlock(code, `${tool.name} exemption`)}</details>` : ''}
    <p>${tool.since ? `Needs ${escHtml(tool.name)} ${tool.since} or later. ` : ''}<a href="${tool.docs}" target="_blank" rel="noopener">${escHtml(tool.name)} docs</a>, read ${checkedOn}.</p></article>`;
}

function renderSnippets(s) {
  const seconds = waitSeconds(s);
  $('snippets').innerHTML = s.tools.length
    ? s.tools.map(id => snippet(toolById(id), seconds)).join('')
    : '<p class="empty">No tools picked. Choose at least one to get its setting.</p>';
}

const VERDICTS = {
  ok: ['good', 'Matches'], default: ['good', 'Covered by the default'], longer: ['good', 'Longer than your wait'],
  short: ['bad', 'Shorter than your wait'], off: ['bad', 'Off'], fixed: ['bad', 'Fixed date'],
  invalid: ['bad', 'Not a valid value'], ignored: ['bad', 'Ignored by Poetry'],
};

function explain(row, tool) {
  const name = tool.name;
  if (row.raw === null) return `${tool.fallback.text}. This entry sets nothing of its own.`;
  if (row.status === 'fixed') return `${name} accepts a date, but the date does not move. Once it is older than your wait it blocks every newer release, including fixes. Use a duration instead.`;
  if (row.status === 'invalid') return `${name} expects ${tool.unit}.`;
  if (row.status === 'ignored') return 'Poetry reads this setting from poetry.toml, not pyproject.toml.';
  if (row.status === 'off') return `New versions from ${tool.id === 'nuget' ? 'this source' : name} install straight away.`;
  const reads = `${name} reads this as ${describe(row.seconds)}`;
  if (row.odd) return `${reads}. The unit may come from another tool: ${name} expects ${tool.unit}.`;
  return row.status === 'ok' ? `${reads}.` : `${reads}. You asked for ${describe(row.want)}.`;
}

function finding(row, seconds) {
  const tool = toolById(row.tool);
  const [tone, word] = row.odd && row.status === 'longer' ? ['warn', 'Far longer than your wait'] : VERDICTS[row.status];
  const written = row.raw === null ? '' : `<p>Line ${row.line}: <code>${escHtml(row.key)}</code> is <code>${escHtml(row.raw || 'empty')}</code></p>`;
  const fix = tone === 'good' ? '' : codeBlock(tool.emit(seconds), `corrected ${tool.name} setting`);
  return `<article class="entry"><div class="entry__head"><h3>${escHtml(tool.name)}</h3><span class="verdict" data-tone="${tone}">${word}</span></div>
    ${written}<p>${escHtml(explain(row, tool))}</p>${fix}</article>`;
}

function nothingFound(toolId, seconds) {
  const tool = toolId && toolById(toolId);
  if (!tool) return '<p class="empty">No waiting period found. Paste the part of the file that sets it, or open the file so its name can be read.</p>';
  return `<article class="entry"><div class="entry__head"><h3>${escHtml(tool.name)}</h3><span class="verdict" data-tone="bad">Not set here</span></div>
    <p>${tool.fallback ? `${escHtml(tool.fallback.text)}. Add this to choose your own:` : 'New versions install straight away. Add this:'}</p>
    ${codeBlock(tool.emit(seconds), `${tool.name} setting`)}</article>`;
}

function renderFindings(s) {
  const seconds = waitSeconds(s);
  const sources = s.files.length ? s.files : s.text.trim() ? [{ name: '', text: s.text }] : [];
  $('clear').hidden = !sources.length;
  let wrong = 0;
  let total = 0;
  $('findings').innerHTML = sources.map(({ name, text }) => {
    const { rows, tool } = checkConfig(text, seconds, name);
    total += rows.length;
    wrong += rows.filter(r => r.odd || !['ok', 'default', 'longer'].includes(r.status)).length;
    const title = name ? `<h2 class="file-name">${escHtml(name)}</h2>` : '<h2 class="sr-only">Result</h2>';
    return title + (rows.map(r => finding(r, seconds)).join('') || nothingFound(tool, seconds));
  }).join('');
  $('checkStatus').textContent = !sources.length ? '' : total
    ? `${total} setting${total === 1 ? '' : 's'} found, ${wrong} to look at.` : 'No waiting period found.';
}

export function render(s) {
  renderControls(s);
  for (const view of ['write', 'check']) {
    const on = s.view === view;
    $(`tab-${view}`).setAttribute('aria-selected', String(on));
    $(`tab-${view}`).tabIndex = on ? 0 : -1;
    $(`panel-${view}`).hidden = !on;
  }
  $('toolPicker').hidden = s.view === 'check';
  if (s.view === 'check') renderFindings(s); else renderSnippets(s);
}
