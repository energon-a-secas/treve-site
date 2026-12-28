import { render } from './render.js';
import { knownTools, parseWait, readHash, save, toHash } from './state.js';
import { $, copyText, debounce, showToast } from './utils.js';

const MAX_BYTES = 1_000_000;
const SAMPLE = '# pnpm-workspace.yaml\npackages:\n  - "apps/*"\nminimumReleaseAge: 7\n';

export function bindEvents(state) {
  const update = () => {
    save(state);
    history.replaceState(null, '', toHash(state));
    render(state);
  };

  $('controls').addEventListener('submit', event => event.preventDefault());

  $('controls').addEventListener('input', event => {
    if (event.target.name === 'tool') {
      state.tools = knownTools([...document.querySelectorAll('[name=tool]:checked')].map(i => i.value));
      return update();
    }
    const wait = parseWait($('amount').value + $('unit').value);
    $('amount').setAttribute('aria-invalid', String(!wait));
    $('waitError').hidden = Boolean(wait);
    $('waitError').textContent = wait ? '' : 'Enter a whole number from 1 to 999.';
    if (wait) { Object.assign(state, wait); update(); }
  });

  $('presets').addEventListener('click', event => {
    const button = event.target.closest('[data-wait]');
    if (!button) return;
    Object.assign(state, parseWait(button.dataset.wait));
    $('amount').removeAttribute('aria-invalid');
    $('waitError').hidden = true;
    update();
  });

  const tabs = document.querySelector('.tabs');
  const show = view => { state.view = view; update(); };
  tabs.addEventListener('click', event => {
    const tab = event.target.closest('[data-view]');
    if (tab) show(tab.dataset.view);
  });
  tabs.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    show(event.key === 'Home' ? 'write' : event.key === 'End' ? 'check' : state.view === 'write' ? 'check' : 'write');
    $(`tab-${state.view}`).focus();
  });

  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-copy]');
    if (!button) return;
    const ok = await copyText(button.parentElement.querySelector('code').textContent);
    showToast(ok ? 'Copied' : 'Copy failed. Select the text instead.');
  });

  $('copyLink').addEventListener('click', async () => {
    const ok = await copyText(location.origin + location.pathname + toHash(state));
    showToast(ok ? 'Link copied. It holds your wait and tools, not your configs.' : 'Copy failed. Use the address bar instead.', { duration: 4000 });
  });

  const recheck = debounce(() => render(state), 150);
  $('config').addEventListener('input', event => {
    state.text = event.target.value;
    state.files = [];
    recheck();
  });

  const setText = text => {
    state.text = text;
    state.files = [];
    $('config').value = text;
    render(state);
  };
  $('sample').addEventListener('click', () => setText(SAMPLE));
  $('clear').addEventListener('click', () => { setText(''); $('config').focus(); });

  async function openFiles(list) {
    const files = [...list];
    if (!files.length) return;
    const small = files.filter(f => f.size <= MAX_BYTES);
    if (small.length < files.length) showToast('Skipped a file over 1 MB. Config files are smaller than that.', { duration: 4000 });
    if (!small.length) return;
    try {
      const read = await Promise.all(small.map(async f => ({ name: f.name, text: await f.text() })));
      setText(read.length === 1 ? read[0].text : '');
      state.files = read;
      render(state);
    } catch {
      showToast('A file could not be read. Paste its contents instead.', { duration: 4000 });
    }
  }
  $('files').addEventListener('change', async event => {
    await openFiles(event.target.files);
    event.target.value = '';
  });
  const drop = $('drop');
  for (const type of ['dragenter', 'dragover']) {
    drop.addEventListener(type, event => { event.preventDefault(); drop.classList.add('is-over'); });
  }
  drop.addEventListener('dragleave', () => drop.classList.remove('is-over'));
  drop.addEventListener('drop', event => {
    drop.classList.remove('is-over');
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    openFiles(event.dataTransfer.files);
  });

  addEventListener('hashchange', () => { readHash(state, location.hash); render(state); });
}
