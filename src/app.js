'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const { parse, parseTime, clock, slice, serialize } = CueSlice;
  const color = n => ['#ff8a60', '#b6a4ff', '#6ddac2', '#ffd36b', '#8fc8ff', '#ffa0cc'][n % 6];
  const compact = n => clock(n, true);
  const number = i => String(i + 1).padStart(2, '0');
  const seconds = n => Number((n / 1000).toFixed(3)) + 's';
  const icons = {
    lock:'M6 10H18Q20 10 20 12V19Q20 21 18 21H6Q4 21 4 19V12Q4 10 6 10M8 10V7A4 4 0 0 1 16 7V10M12 14V17',
    book:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
    folder:'M3 18V6Q3 4 5 4H10L12 7H19Q21 7 21 9V10M3 18L5 11H22L20 19Q20 20 18 20H5Q3 20 3 18Z',
    download:'M12 3V15M7 10L12 15L17 10M4 15V19Q4 21 6 21H18Q20 21 20 19V15',
    timeline:'M2 10V14M6 6V18M10 3V21M14 8V16M18 5V19M22 10V14',
    minus:'M5 12H19', plus:'M5 12H19M12 5V19', close:'M6 6L18 18M6 18L18 6',
    pointer:'M4 3L10 21L13 13L21 10Z M13 13L20 20',
    clock:'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 7V12L16 14',
    save:'M5 3H16L21 8V20Q21 21 20 21H4Q3 21 3 20V5Q3 3 5 3M8 3V9H16V3M8 21V14H16V21',
    reset:'M3 5V11H9M3 11A9 9 0 1 1 5 18',
    scissors:'M9 6A3 3 0 1 1 3 6A3 3 0 1 1 9 6M9 18A3 3 0 1 1 3 18A3 3 0 1 1 9 18M8 8L20 20M8 16L20 4',
    up:'M6 14L12 8L18 14', down:'M6 10L12 16L18 10',
    trash:'M4 6H20M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17',
    pencil:'M4 16L16 4Q18 2 20 4Q22 6 20 8L8 20L3 21ZM14 6L18 10'
  };
  const icon = name => '<i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="' + icons[name] + '"/></svg></i>';
  document.querySelectorAll('[data-icon]').forEach(e => e.outerHTML = icon(e.dataset.icon));
  const element = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  let project, doc, active, output, extent, timer, drag, dirty, editing;
  let joined = true;
  const limit = 100;
  const stem = () => project.name.replace(/\.(srt|vtt|webvtt)$/i, '')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '-').slice(0, 90) || 'captions';
  const newCut = (start, end, tint) => ({start, end, tint, edits: {}});
  const key = () => project.cuts[active];
  const makeProject = (name, source, cuts) => ({cueSlice: 1, name, source, cuts, shift: 0});

  function notify(message) {
    clearTimeout(timer);
    $('notice').textContent = message;
    $('notice').hidden = false;
    timer = setTimeout(() => $('notice').hidden = true, 5300);
  }

  function confirmAction(title, info, action) {
    $('confirm-title').textContent = title;
    $('confirm-info').textContent = info;
    $('proceed').onclick = () => {
      $('confirm-dialog').close();
      action();
    };
    $('confirm-dialog').showModal();
  }

  function tryChange(action) {
    const old = structuredClone(project);
    const previous = active;
    try {
      action();
      refresh();
      dirty = true;
    } catch (error) {
      project = old;
      active = previous;
      refresh();
      notify(error.message);
    }
  }

  function validate(p, parsed) {
    if (p.cueSlice !== 1 || typeof p.name !== 'string' || !p.name.trim() ||
        !Array.isArray(p.cuts) || !p.cuts.length || p.cuts.length > limit ||
        !Number.isInteger(p.shift) || Math.abs(p.shift) > 99999999) {
      throw new Error('Invalid CueSlice project.');
    }
    if (p.cuts.length * parsed.cues.length > 1500000) throw new Error('Too many cuts for this file.');
    for (const c of p.cuts) {
      if (!Number.isInteger(c.tint) || c.tint < 0 || !c.edits || typeof c.edits !== 'object' ||
          Array.isArray(c.edits) || Object.entries(c.edits).some(([id, value]) =>
            !/^\d+$/.test(id) || +id >= parsed.cues.length || typeof value !== 'string' ||
            !value.trim() || /\n\s*\n|-->|[\0\r]/.test(value))) {
        throw new Error('Invalid cut data in this project.');
      }
    }
    slice(parsed.cues, p.cuts, p.shift);
  }

  function load(p, parsed, demo = false) {
    validate(p, parsed);
    function replace() {
      doc = parsed;
      project = p;
      active = 0;
      joined = true;
      dirty = false;
      $('badge').hidden = !demo;
      $('name').textContent = $('name').title = p.name;
      $('stats').textContent = doc.cues.length + ' captions  ·  ' + compact(doc.duration) + ' source length';
      $('warning').hidden = !doc.warnings.length;
      $('warning').textContent = doc.warnings.join(' ');
      $('cuts').scrollTop = 0;
      $('preview').scrollTop = 0;
      document.querySelector('input[name="format"][value="' + doc.format + '"]').checked = true;
      refresh();
    }
    if (dirty) confirmAction('Replace your current work?', 'Unsaved cuts and caption edits will be lost.', replace);
    else replace();
  }

  function demo() {
    load(makeProject('Lagos at dawn.srt', demoText, [
      newCut(2000, 16000, 0), newCut(25500, 42000, 1), newCut(52500, 68500, 2)
    ]), parse(demoText), true);
  }

  async function openFile(file) {
    if (!file) return;
    try {
      if (file.size > 16 * 1024 * 1024) throw new Error('Choose a subtitle or project file up to 16 MB.');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (/\.json$/i.test(file.name)) {
        const p = JSON.parse(text);
        if (typeof p?.source !== 'string') throw new Error('Choose a CueSlice project file.');
        load(p, parse(p.source));
      } else {
        const parsed = parse(text);
        load(makeProject(file.name, text, [newCut(0, parsed.duration, 0)]), parsed);
      }
    } catch (error) { notify('Could not open file. ' + error.message); }
  }

  function renderTrack() {
    const track = $('track');
    const width = track.clientWidth;
    const height = track.clientHeight;
    const unit = width / extent;
    const intervals = Math.min(extent, width < 500 ? 4 : width < 780 ? 6 : 12);
    const ruler = $('ruler');
    ruler.style.setProperty('--tick', 100 / intervals / 5 + '%');
    ruler.replaceChildren();
    for (let i = 0; i <= intervals; i++) {
      const t = Math.round(i * extent / intervals);
      let label = compact(t);
      if (extent >= intervals * 1000) label = label.split('.')[0];
      if (extent < intervals * 1000) label = Number((t / 1000).toFixed(3)) + 's';
      const tick = element('b');
      const n = element('span', '', label);
      n.style.left = tick.style.left = (i / intervals * 100) + '%';
      ruler.append(n, tick);
    }
    const canvas = $('bars');
    const ratio = window.devicePixelRatio || 1;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    const blocks = tint => {
      ctx.fillStyle = tint;
      for (const cue of doc.cues) {
        const x = (cue.start + project.shift) * unit;
        const w = Math.max(1, (cue.end - cue.start) * unit - 1);
        const y = height * 0.42;
        const h = height * 0.39;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 3);
        ctx.fill();
      }
    };
    blocks('#515563');
    $('regions').replaceChildren();
    const order = project.cuts.map((_, n) => n).filter(i => i !== active).concat(active);
    for (const i of order) {
      const c = project.cuts[i];
      const x = c.start * unit;
      const w = (c.end - c.start) * unit;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, 0, w, height);
      ctx.clip();
      ctx.globalAlpha = active === i ? 1 : 0.83;
      blocks(color(c.tint));
      ctx.restore();
      const region = element('div', 'region' + (active === i ? ' selected' : '') + (w < 49 ? ' narrow' : ''));
      region.style.setProperty('--color', color(c.tint));
      region.style.left = x + 'px';
      region.style.width = Math.max(2, w) + 'px';
      region.dataset.cut = i;
      region.title = 'Cut ' + number(i) + ' · ' + compact(c.start) + ' – ' + compact(c.end);
      region.append(element('span', 'number', number(i)));
      if (i === active) {
        for (const side of ['start', 'end']) {
          const handle = element('div', 'edge ' + side);
          handle.dataset.edge = side;
          region.append(handle);
        }
      }
      $('regions').append(region);
    }
    $('span').textContent = 'Cut ' + number(active) + '  /  ' + compact(key().start) + ' – ' + compact(key().end);
  }

  function choose(i) {
    active = i;
    $('preview').scrollTop = 0;
    [...$('cuts').children].forEach((row, n) => {
      row.classList.toggle('selected', i === n);
      row.querySelector('button').setAttribute('aria-pressed', String(i === n));
    });
    renderTrack();
    renderPreview();
  }

  function renderCuts() {
    $('cuts').replaceChildren();
    $('cut-count').textContent = project.cuts.length;
    project.cuts.forEach((cut, i) => {
      const row = element('div', 'cut-grid cut' + (active === i ? ' selected' : ''));
      row.style.setProperty('--color', color(cut.tint));
      const select = element('button', 'index', number(i));
      select.setAttribute('aria-label', 'Select cut ' + (i + 1));
      select.setAttribute('aria-pressed', String(i === active));
      row.onclick = () => choose(i);
      row.append(select);
      for (const side of ['start', 'end']) {
        const input = element('input', 'time' + (cut[side] >= 3600000 ? ' long' : ''));
        input.setAttribute('aria-label', 'Cut ' + (i + 1) + ' ' + (side === 'start' ? 'in' : 'out'));
        input.value = compact(cut[side]);
        input.onfocus = () => { if (active !== i) choose(i); input.select(); };
        input.onkeydown = e => {
          if (e.key === 'Escape') input.value = compact(cut[side]);
          if (['Escape', 'Enter'].includes(e.key)) input.blur();
        };
        input.onchange = () => {
          try {
            const next = parseTime(input.value);
            if (side === 'start' ? next >= cut.end : next <= cut.start) throw new Error('Out must be later than in.');
            const original = cut[side];
            cut[side] = next;
            try { recalculate(); } catch (e) { cut[side] = original; throw e; }
            dirty = true;
            row.querySelector('.length').textContent = seconds(cut.end - cut.start);
            renderTrack();
            renderPreview();
          } catch (e) { notify(e.message); }
          input.value = compact(cut[side]);
          input.classList.toggle('long', cut[side] >= 3600000);
        };
        row.append(input);
      }
      row.append(element('span', 'length', seconds(cut.end - cut.start)));
      const controls = element('div', 'row-buttons');
      const action = (label, glyph, disabled, fn) => {
        const b = element('button', 'icon');
        b.innerHTML = icon(glyph);
        b.title = label;
        b.setAttribute('aria-label', label);
        b.disabled = disabled;
        b.onclick = e => { e.stopPropagation(); fn(); };
        controls.append(b);
      };
      function move(delta) {
        tryChange(() => {
          project.cuts.splice(i, 1);
          active = i + delta;
          project.cuts.splice(active, 0, cut);
        });
      }
      action('Move cut ' + (i + 1) + ' up', 'up', i === 0, () => move(-1));
      action('Move cut ' + (i + 1) + ' down', 'down', i === project.cuts.length - 1, () => move(1));
      action('Delete cut ' + (i + 1), 'trash', project.cuts.length === 1, () => {
        const remove = () => tryChange(() => {
          const current = key();
          project.cuts.splice(i, 1);
          active = current === cut ? Math.min(i, project.cuts.length - 1) : project.cuts.indexOf(current);
        });
        if (Object.keys(cut.edits).length) confirmAction('Delete this cut?', 'Its caption edits will also be removed.', remove);
        else remove();
      });
      row.append(controls);
      $('cuts').append(row);
    });
  }

  function renderPreview() {
    $('joined').setAttribute('aria-pressed', String(joined));
    $('single').setAttribute('aria-pressed', String(!joined));
    const items = joined ? output.joined : output.clips[active];
    const preview = $('preview');
    const top = preview.scrollTop;
    const initialSize = top ? Math.max(100, preview.querySelectorAll('.caption').length) : 100;
    preview.replaceChildren();
    const count = items.filter(c => c.trimmed).length;
    $('preview-info').textContent = items.length + ' captions  ·  ' +
      (count ? count + ' shortened at cuts' : 'No shortened captions');
    $('review').firstElementChild.hidden = !count;
    $('review').lastElementChild.textContent = (count ? 'Shortened at a cut. ' : '') + 'Click any caption to edit its text.';
    if (!items.length) preview.append(element('p', 'empty', 'No captions in this range. Check your cut points and caption shift.'));
    let index = 0;
    function more() {
      const page = items.slice(index, index + (index === 0 ? initialSize : 100));
      index += page.length;
      for (const cue of page) {
        const row = element('button', 'caption');
        row.style.setProperty('--color', color(project.cuts[cue.cut].tint));
        row.title = 'Cut ' + number(cue.cut) + ' · ' + compact(cue.start) + ' – ' + compact(cue.end);
        row.append(element('span', 'marker'), element('span', 'stamp', compact(cue.start)), element('span', 'copy', cue.text));
        const symbol = element('span', cue.trimmed ? '' : 'pencil');
        symbol.innerHTML = icon(cue.trimmed ? 'scissors' : 'pencil');
        if (cue.trimmed) symbol.setAttribute('aria-label', 'Shortened');
        row.append(symbol);
        row.onclick = () => {
          editing = cue;
          $('words').setCustomValidity('');
          $('words').value = cue.text;
          $('edit-info').textContent = row.title + '. Changes apply only to this cut.';
          $('edit-dialog').showModal();
          $('words').focus();
        };
        preview.append(row);
      }
      if (index < items.length) {
        const next = element('button', 'plain wide', 'Show more captions');
        next.onclick = () => { next.remove(); more(); };
        preview.append(next);
      }
    }
    more();
    preview.scrollTop = top;
  }

  function recalculate() {
    if (doc.cues.length * project.cuts.length > 1500000) throw new Error('Too many cuts for this file.');
    output = slice(doc.cues, project.cuts, project.shift);
    for (const list of [output.joined, ...output.clips]) {
      for (const c of list) c.text = project.cuts[c.cut].edits[c.id] ?? c.text;
    }
    extent = Math.max(doc.duration, doc.duration + project.shift, ...project.cuts.map(c => c.end));
    $('total').textContent = compact(output.duration);
    $('shift').value = project.shift;
    $('export').disabled = !output.joined.length;
  }

  function refresh() {
    recalculate();
    renderTrack();
    renderCuts();
    renderPreview();
  }

  function download(name, data, type) {
    const link = element('a');
    link.download = name;
    link.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  const checked = name => document.querySelector('input[name="' + name + '"]:checked').value;
  function exportInfo() {
    const mode = checked('mode');
    const items = mode === 'single' ? output.clips[active] : output.joined;
    const empty = mode === 'zip' ? output.clips.filter(c => !c.length).length : 0;
    $('export-info').textContent = items.length ? items.length + ' captions. ' +
      (mode === 'zip' ? (output.clips.length - empty) + ' files. ' + (empty ? empty + ' empty cuts skipped.' : '') :
        mode === 'joined' ? 'Cuts play in list order.' : 'Cut ' + number(active) + ' starts at zero.') :
      'There are no captions in this cut.';
    $('download').disabled = !items.length;
  }
  $('export').onclick = () => {
    document.querySelector('input[name="mode"][value="' + (joined ? 'joined' : 'single') + '"]').checked = true;
    exportInfo();
    $('export-dialog').showModal();
  };
  $('export-dialog').onchange = exportInfo;
  $('download').onclick = () => {
    const format = checked('format');
    const mode = checked('mode');
    const filename = i => stem() + '-cut-' + number(i) + '.' + format;
    if (mode === 'zip') {
      const files = output.clips.flatMap((list, i) => list.length ?
        [{ name: filename(i), text: serialize(list, format) }] : []);
      download(stem() + '-cuts.zip', zipTextFiles(files));
    } else {
      const single = mode === 'single';
      download(single ? filename(active) : stem() + '-joined.' + format,
        serialize(single ? output.clips[active] : output.joined, format), 'text/plain;charset=utf-8');
    }
    $('export-dialog').close();
  };

  $('apply').onclick = () => {
    const text = $('words').value.trim();
    if (!text || /\n\s*\n|-->|[\0\r]/.test(text)) {
      $('words').setCustomValidity('Use nonempty text without blank lines or timing arrows.');
      $('words').reportValidity();
      return;
    }
    project.cuts[editing.cut].edits[editing.id] = text;
    dirty = true;
    $('edit-dialog').close();
    recalculate();
    renderPreview();
  };
  $('words').oninput = () => $('words').setCustomValidity('');
  $('restore').onclick = () => {
    $('words').value = doc.cues.find(c => c.id === editing.id).text;
    $('words').setCustomValidity('');
  };
  $('add').onclick = () => {
    if (project.cuts.length >= limit) return notify('This project has reached 100 cuts.');
    tryChange(() => {
      const start = key().end < extent ? key().end : 0;
      const tint = Math.max(...project.cuts.map(c => c.tint)) + 1;
      active = project.cuts.length;
      project.cuts.push(newCut(start, Math.min(start + 10000, extent), tint));
    });
    $('cuts').scrollTop = $('cuts').scrollHeight;
    $('cuts').lastElementChild.querySelector('input').focus({preventScroll:true});
  };
  $('reset').onclick = () => confirmAction('Return to full length?', 'This removes all cuts, caption edits and timing shifts.', () =>
    tryChange(() => {
      active = 0;
      project.shift = 0;
      project.cuts = [newCut(0, doc.duration, 0)];
    }));
  $('save').onclick = () => {
    const blob = new Blob([JSON.stringify(project)], {type:'application/json'});
    if (blob.size > 16 * 1024 * 1024) return notify('Project exceeds 16 MB. Export the captions instead.');
    download(stem() + '.cueslice.json', blob);
    dirty = false;
  };

  function setShift(value) {
    tryChange(() => {
      if (!Number.isInteger(value) || Math.abs(value) > 99999999) throw new Error('Use a whole number of milliseconds up to 99999999.');
      project.shift = value;
    });
  }
  $('shift').onchange = () => {
    const value = $('shift').value.trim();
    if (!/^[+-]?\d+$/.test(value)) {
      $('shift').value = project.shift;
      return notify('Enter a whole number of milliseconds.');
    }
    setShift(Number(value));
  };
  $('shift').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  $('minus').onclick = () => setShift(project.shift - 100);
  $('plus').onclick = () => setShift(project.shift + 100);
  $('joined').onclick = () => { joined = true; choose(active); };
  $('single').onclick = () => { joined = false; choose(active); };
  $('guide').onclick = () => $('help').showModal();
  $('cancel').onclick = () => $('confirm-dialog').close();
  $('demo').onclick = () => { $('help').close(); demo(); };
  document.querySelectorAll('.close').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('open').onclick = () => $('file').click();
  $('file').onchange = e => { openFile(e.target.files[0]); e.target.value = ''; };
  window.ondragover = e => {
    e.preventDefault();
    if (!document.querySelector('dialog[open]')) $('drop').hidden = false;
  };
  window.ondragleave = e => { if (!e.relatedTarget) $('drop').hidden = true; };
  window.ondrop = e => {
    e.preventDefault();
    $('drop').hidden = true;
    if (!document.querySelector('dialog[open]')) openFile(e.dataTransfer.files[0]);
  };
  $('track').onpointerdown = e => {
    const region = e.target.closest('.region');
    if (!region || e.button !== 0 || drag) return;
    const side = e.target.dataset.edge;
    if (!side) return choose(Number(region.dataset.cut));
    e.preventDefault();
    $('track').setPointerCapture(e.pointerId);
    drag = { id:e.pointerId, side, origin:e.clientX, time:key()[side], extent };
  };
  $('track').onpointermove = e => {
    if (!drag || drag.id !== e.pointerId) return;
    const delta = Math.round((e.clientX - drag.origin) * drag.extent / $('track').clientWidth);
    const time = drag.time + delta;
    const cut = key();
    const old = cut[drag.side];
    cut[drag.side] = drag.side === 'start' ? Math.max(0, Math.min(time, cut.end - 1)) :
      Math.min(drag.extent, Math.max(time, cut.start + 1));
    try { recalculate(); } catch (error) { cut[drag.side] = old; return notify(error.message); }
    extent = drag.extent;
    dirty = true;
    renderTrack();
    const row = $('cuts').children[active];
    row.querySelectorAll('input')[drag.side === 'start' ? 0 : 1].value = compact(cut[drag.side]);
    row.querySelector('.length').textContent = seconds(cut.end - cut.start);
  };
  $('track').onlostpointercapture = () => {
    if (!drag) return;
    drag = null;
    refresh();
  };
  window.addEventListener('resize', renderTrack);
  demo();
})();
