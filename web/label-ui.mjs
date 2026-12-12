// The label picker (a searchable multi-select) and the Labels page.
import { createLabel, isArtistType, normalizeName } from './studio-model.mjs';
import { escapeHtml as esc } from './html.mjs';
export const labelTypeName = type => type === 'Style & timing' || type === 'Style' ? 'Styles' : type === 'Moves' ? 'Moves' : type === 'Technique' ? 'Techniques' : type === 'Teacher' ? 'Artist' : type;
let pickerSequence = 0;
/** Searchable, multi-select dropdown with keyboard navigation and explicit creation. */
export function labelPicker(container, { labels, selected = [], title, artists = false, allowCreate = false, dance = 'Both', createType = 'Technique', onChange, onCreate = (name, type, dance) => null }) {
  const id = `picker-${++pickerSequence}`, chosen = new Set(selected); let active = -1;
  container.innerHTML = `<details class="label-picker"><summary>${esc(title)} <span class="picker-count">${chosen.size || ''}</span></summary><div class="picker-panel"><input type="search" class="picker-search" role="combobox" aria-expanded="false" aria-controls="${id}" aria-autocomplete="list" placeholder="Search ${esc(title.toLocaleLowerCase())}…" aria-label="${esc(title)}"><div class="picker-options" role="listbox" aria-label="${esc(title)}" aria-multiselectable="true" id="${id}"></div><div class="picker-create"></div></div></details><div class="selected-tags"></div>`;
  const details = container.querySelector('details'), search = container.querySelector('input'), list = container.querySelector('.picker-options'), create = container.querySelector('.picker-create'), tags = container.querySelector('.selected-tags');
  const available = () => labels().filter(l => (artists ? isArtistType(l.type) : !isArtistType(l.type)) && (artists || !dance || dance === 'Both' || l.dance === 'Both' || l.dance === dance));
  function refresh() {
    const query = normalizeName(search.value), matches = available().filter(l => normalizeName(`${l.name} ${l.type} ${l.dance}`).includes(query)); active = -1; search.removeAttribute('aria-activedescendant');
    list.innerHTML = matches.length ? matches.map((l, i) => `<button type="button" role="option" id="${id}-${i}" data-id="${esc(l.id)}" aria-selected="${chosen.has(l.id)}" class="picker-option"><span>${esc(l.name)}<small>${l.dance !== 'Both' ? esc(l.dance) : 'Available for both dances'}</small></span><span aria-hidden="true">${chosen.has(l.id) ? '✓' : '+'}</span></button>`).join('') : `<p class="picker-empty">No matching ${esc(title.toLocaleLowerCase())}.</p>`;
    create.innerHTML = allowCreate && query && !available().some(l => normalizeName(l.name) === query) ? `<button type="button" class="text-button">+ Create ${esc(artists ? 'artist' : 'label')} “${esc(search.value.trim())}”</button>` : '';
    create.querySelector('button')?.addEventListener('click', async event => {
      const button = event.currentTarget; button.disabled = true;
      try { const label = await onCreate(search.value.trim(), artists ? 'Artist' : createType, dance); if (label) { chosen.add(label.id); search.value = ''; commit(); } }
      finally { if (button.isConnected) button.disabled = false; }
    });
    list.querySelectorAll('button').forEach(button => button.addEventListener('click', () => { const id = button.dataset.id; chosen.has(id) ? chosen.delete(id) : chosen.add(id); commit(); search.focus(); }));
    tags.innerHTML = labels().filter(l => chosen.has(l.id)).map(l => `<button type="button" class="tag" data-id="${esc(l.id)}" aria-label="Remove ${esc(l.name)}">${esc(l.name)} <span aria-hidden="true">×</span></button>`).join('');
    tags.querySelectorAll('button').forEach(button => button.addEventListener('click', () => { chosen.delete(button.dataset.id); commit(); }));
    container.querySelector('.picker-count').textContent = chosen.size ? String(chosen.size) : '';
  }
  function commit() { onChange([...chosen]); refresh(); }
  search.addEventListener('input', refresh);
  details.addEventListener('toggle', () => { search.setAttribute('aria-expanded', String(details.open)); if (details.open) search.focus(); });
  search.addEventListener('keydown', event => {
    const options = [...list.querySelectorAll('button')];
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); details.open = false; details.querySelector('summary').focus(); }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); if (!details.open) details.open = true; active = Math.max(0, Math.min(options.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1))); search.setAttribute('aria-activedescendant', options[active]?.id || ''); options.forEach((el, i) => el.classList.toggle('keyboard-active', i === active)); options[active]?.scrollIntoView({ block: 'nearest' }); }
    if (event.key === 'Enter') { event.preventDefault(); options[active]?.click(); }
  });
  refresh();
}
// The Labels page.
export function renderLabelManager(page, ctx) {
  const categories = [
    { type: 'Style & timing', title: 'Styles', singular: 'style', types: ['Style & timing', 'Style'] },
    { type: 'Moves', title: 'Moves', singular: 'move', types: ['Moves'] },
    { type: 'Position', title: 'Positions', singular: 'position', types: ['Position'] },
    { type: 'Technique', title: 'Techniques', singular: 'technique', types: ['Technique'] },
    { type: 'Musicality', title: 'Musicality', singular: 'musicality label', types: ['Musicality'] },
    { type: 'Artist', title: 'Artists', singular: 'artist', types: ['Artist', 'Teacher'] },
    { type: 'Video type', title: 'Video types', singular: 'video type', types: ['Video type'] },
  ];
  // Levels are a fixed video field, not editable vocabulary labels.
  categories.push({ type: 'Level', title: 'Levels', singular: 'level', types: ['Level'] });
  const fixedLevels = ['Basic', 'Intermediate', 'Advanced'];
  let active = categories[0];
  const belongs = (label, category = active) => category.types.includes(label.type);
  page.innerHTML = `<div class="page-heading"><div><span class="eyebrow">YOUR DANCE VOCABULARY</span><h1>Labels</h1><p>Manage your dance vocabulary by category. Set each video’s Level in its detail form.</p></div></div><div class="label-category-tabs" role="tablist" aria-label="Label categories">${categories.map((category, i) => `<button type="button" role="tab" id="label-tab-${i}" aria-controls="label-category-panel" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-label-category="${i}">${esc(category.title)} <span class="label-tab-count" aria-hidden="true"></span></button>`).join('')}</div><div id="label-category-panel" role="tabpanel" aria-labelledby="label-tab-0" class="label-workspace"><section class="editor-panel" id="label-create-panel"><h2 id="label-create-heading">Add style</h2><form id="label-form"><label class="field"><span class="field-label">Name</span><input id="new-label-name" maxlength="80" required placeholder="Enter a name"></label><label class="field"><span class="field-label">Dance</span><select id="new-label-dance"><option>Both</option><option>Salsa</option><option>Bachata</option></select></label><p class="form-error" id="label-error" role="alert"></p><button class="button primary" type="submit" id="label-create-submit">Add style</button></form></section><section class="label-directory"><div class="directory-toolbar"><label class="search-box"><input id="manage-label-search" type="search" placeholder="Search styles" aria-label="Search styles"></label></div><p class="label-result-count muted" id="label-result-count" role="status"></p><div id="label-list"></div></section></div>`;
  const tabs = [...page.querySelectorAll('[data-label-category]')];
  const search = page.querySelector('#manage-label-search');
  const updateCategory = () => {
    const index = categories.indexOf(active);
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      const count = categories[i].type === 'Level' ? fixedLevels.length : ctx.state().labels.filter(label => belongs(label, categories[i])).length;
      tab.querySelector('.label-tab-count').textContent = String(count);
    });
    page.querySelector('#label-category-panel').setAttribute('aria-labelledby', tabs[index].id);
    page.querySelector('#label-create-panel').hidden = active.type === 'Level';
    page.querySelector('#label-create-heading').textContent = 'Add ' + active.singular;
    page.querySelector('#label-create-submit').textContent = 'Add ' + active.singular;
    search.placeholder = 'Search ' + active.title.toLocaleLowerCase();
    search.setAttribute('aria-label', search.placeholder);
  };
  function selectCategory(index) {
    if (active === categories[index]) return;
    active = categories[index];
    search.value = '';
    page.querySelector('#new-label-name').value = '';
    page.querySelector('#label-error').textContent = '';
    render();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectCategory(i));
    tab.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowRight') next = (i + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (i + tabs.length - 1) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault();
      selectCategory(next);
      tabs[next].focus();
    });
  });
  const render = () => {
    updateCategory();
    const query = normalizeName(search.value);
    const list = page.querySelector('#label-list');
    const videoIds = new Set(ctx.videos().map(video => video.id));
    if (active.type === 'Level') {
      const counts = new Map(fixedLevels.map(level => [level, 0]));
      let unset = 0;
      for (const id of videoIds) {
        const level = ctx.state().meta[id]?.level;
        if (counts.has(level)) counts.set(level, counts.get(level) + 1);
        else unset++;
      }
      const levels = fixedLevels.filter(level => normalizeName(level).includes(query));
      page.querySelector('#label-result-count').textContent = `${levels.length} of ${fixedLevels.length} levels · ${videoIds.size} videos · ${unset} without a level`;
      list.innerHTML = levels.length ? levels.map(level => `<article class="label-row"><span class="label-symbol" aria-hidden="true">#</span><div class="label-row-main"><strong>${esc(level)}</strong><span>Level · ${counts.get(level)} videos</span></div></article>`).join('') : '<div class="empty-state"><h3>No matching levels.</h3><p>Try another search.</p></div>';
      return;
    }
    const categoryLabels = ctx.state().labels.filter(l => belongs(l));
    const labels = categoryLabels.filter(l => normalizeName(`${l.name} ${l.dance}`).includes(query)).sort((a, b) => a.name.localeCompare(b.name) || a.dance.localeCompare(b.dance));
    page.querySelector('#label-result-count').textContent = `${labels.length} of ${categoryLabels.length} labels`;
    const usage = new Map();
    for (const id of videoIds) {
      const meta = ctx.state().meta[id] || {};
      for (const id of new Set([...(meta.moveIds || []), ...(meta.styleTimingIds || []), ...(meta.labelIds || []), ...(meta.artistIds || [])])) usage.set(id, (usage.get(id) || 0) + 1);
    }
    list.innerHTML = labels.length ? labels.map(l => `<article class="label-row"><span class="label-symbol" aria-hidden="true">${isArtistType(l.type) ? 'A' : '#'}</span><div class="label-row-main"><strong>${esc(l.name)}</strong><span>${esc(labelTypeName(l.type))} · ${esc(l.dance)} · ${usage.get(l.id) || 0} videos</span></div><button class="text-button" data-edit="${esc(l.id)}" aria-label="Edit ${esc(l.name)}">Edit</button><button class="icon-button" data-delete="${esc(l.id)}" aria-label="Delete ${esc(l.name)}">×</button></article>`).join('') : `<div class="empty-state"><h3>${query ? 'No matching labels.' : 'No labels in this category yet.'}</h3><p>${query ? 'Try another search.' : active.type === 'Level' ? 'Levels are set in the video detail form.' : 'Add your first label using the form.'}</p></div>`;
    list.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => {
      const label = ctx.state().labels.find(l => l.id === button.dataset.edit);
      const row = button.closest('article'); row.innerHTML = `<form class="inline-label-editor"><input aria-label="Label name" value="${esc(label.name)}" required maxlength="80"><button class="button primary small">Save</button><button type="button" class="button subtle small">Cancel</button></form>`;
      row.querySelector('input').focus(); row.querySelector('button[type=button]').onclick = render;
      row.querySelector('form').onsubmit = async event => {
        event.preventDefault();
        const name = row.querySelector('input').value.trim();
        if (!name || ctx.state().labels.some(l => l.id !== label.id && categories.some(category => belongs(label, category) && belongs(l, category)) && (isArtistType(label.type) || l.dance === label.dance) && normalizeName(l.name) === normalizeName(name))) { ctx.toast('A label with that name and type already exists.'); return; }
        const previousName = label.name;
        label.name = name;
        try {
          const saved = ctx.saveLabels ? await ctx.saveLabels() : ctx.save();
          if (saved === false) throw new Error('The label could not be saved.');
          render(); ctx.toast('Label updated');
        } catch (error) { label.name = previousName; ctx.toast('Label was not saved: ' + error.message); render(); }
      };
    }));
    list.querySelectorAll('[data-delete]').forEach(button => button.addEventListener('click', () => {
      const label = ctx.state().labels.find(l => l.id === button.dataset.delete); const dialog = document.createElement('dialog');
      dialog.innerHTML = `<h2>Delete “${esc(label.name)}”?</h2><p class="muted">This removes the label from every shared video detail. Video files are kept.</p><div class="dialog-footer"><button class="button subtle" data-cancel>Keep label</button><button class="button danger" data-confirm>Delete label</button></div>`; document.body.append(dialog); dialog.showModal();
      dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close()); dialog.addEventListener('close', () => dialog.remove());
      dialog.querySelector('[data-confirm]').addEventListener('click', async event => {
        const confirm = /** @type {HTMLButtonElement} */ (event.currentTarget);
        const previousLabels = ctx.state().labels;
        const previousMeta = JSON.parse(JSON.stringify(ctx.state().meta));
        ctx.state().labels = ctx.state().labels.filter(item => item.id !== label.id);
        for (const meta of Object.values(ctx.state().meta)) {
          for (const key of ['labelIds', 'artistIds', 'moveIds', 'styleTimingIds']) meta[key] = (meta[key] || []).filter(id => id !== label.id);
        }
        confirm.disabled = true; confirm.textContent = 'Saving…';
        try {
          const saved = ctx.saveLabels ? await ctx.saveLabels() : ctx.save();
          if (saved === false) throw new Error('The change was not saved.');
          dialog.close(); render(); ctx.toast('Label removed from shared video details');
        } catch (error) {
          ctx.state().labels = previousLabels; ctx.state().meta = previousMeta;
          dialog.querySelector('.muted').textContent = `The shared change failed: ${error.message}. Try again.`;
          confirm.disabled = false; confirm.textContent = 'Try again';
        }
      });
    }));
  };
  page.querySelector('#label-form').onsubmit = async event => {
    event.preventDefault();
    if (active.type === 'Level') return;
    const name = page.querySelector('#new-label-name').value, type = active.type, dance = page.querySelector('#new-label-dance').value;
    const before = ctx.state().labels.length;
    let created;
    try {
      if (ctx.state().labels.some(label => belongs(label) && (type === 'Artist' || label.dance === dance) && normalizeName(label.name) === normalizeName(name))) throw new Error('This label already exists in this category.');
      createLabel(ctx.state().labels, name, type, dance);
      if (before === ctx.state().labels.length) throw new Error('This label already exists. Select it in a video’s dropdown.');
      created = ctx.state().labels.at(-1);
      const saved = ctx.saveLabels ? await ctx.saveLabels() : ctx.save();
      if (saved === false) throw new Error('The label could not be saved.');
      page.querySelector('#new-label-name').value = ''; page.querySelector('#label-error').textContent = ''; search.value = ''; render(); ctx.toast('Label created');
    } catch (error) {
      if (ctx.state().labels.length > before) ctx.state().labels = ctx.state().labels.filter(item => item !== created);
      page.querySelector('#label-error').textContent = 'Label was not saved: ' + error.message;
    }
  };
  search.oninput = render; render();
}
