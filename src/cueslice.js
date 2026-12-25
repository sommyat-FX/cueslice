/* Integer millisecond subtitle operations, shared by the browser and Node. */
'use strict';

const CueSlice = (() => {
  const MAX = 36000000000 - 1;
  const checkTime = ms => Number.isSafeInteger(ms) && ms >= 0 && ms <= MAX;

  function parseTime(input) {
    const parts = String(input).trim().replace(',', '.').split(':');
    const tail = parts.pop().match(/^(\d+)(?:\.(\d{1,3}))?$/);
    if (!tail || parts.length > 2 || parts.some(p => !/^\d+$/.test(p)) ||
        (parts.length && +tail[1] >= 60) || (parts.length === 2 && +parts[1] >= 60)) {
      throw new Error('Use seconds, MM:SS.mmm or HH:MM:SS.mmm.');
    }
    const mins = parts.reduce((n, part) => n * 60 + Number(part), 0);
    const ms = (mins * 60 + Number(tail[1])) * 1000 + Number((tail[2] || '').padEnd(3, '0'));
    if (!checkTime(ms)) throw new Error('Time is outside the supported range.');
    return ms;
  }

  function clock(ms, compact = false, separator = '.') {
    if (!checkTime(ms)) throw new Error('Invalid time in milliseconds.');
    const pad = n => String(n).padStart(2, '0');
    const h = Math.floor(ms / 3600000);
    const m = Math.floor(ms / 60000) % 60;
    const s = Math.floor(ms / 1000) % 60;
    return (compact && !h ? '' : pad(h) + ':') + pad(m) + ':' + pad(s) +
      separator + String(ms % 1000).padStart(3, '0');
  }

  function parse(source) {
    const normalized = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
    if (!normalized || normalized.includes('\0')) {
      throw new Error('Open a nonempty UTF-8 SRT or WebVTT file.');
    }
    const blocks = normalized.split(/\n[ \t]*\n(?:[ \t]*\n)*/);
    const webvtt = /^WEBVTT(?:[ \t\n]|$)/.test(blocks[0]);
    const warnings = new Set();
    const cues = [];
    if (webvtt) {
      const header = blocks.shift();
      if (header.includes('-->')) throw new Error('Add a blank line after the WEBVTT header.');
      if (header.includes('\n')) warnings.add('WebVTT header metadata was omitted.');
    }
    for (const [index, block] of blocks.entries()) {
      if (webvtt && /^(?:NOTE|STYLE|REGION)(?:[ \t\n]|$)/.test(block)) {
        warnings.add('Notes, regions and style blocks are omitted.');
        continue;
      }
      const lines = block.split('\n');
      const fail = message => { throw new Error('Block ' + (index + 1) + ' — ' + message); };
      if (!lines[0].includes('-->')) lines.shift(); // Optional cue identifier.
      const match = (lines.shift() || '').trim().match(/^(\S+)\s*-->\s*(\S+)(?:\s+(.+))?$/);
      if (!match) fail('Expected a start and end time separated by -->.');
      if (match[3]) warnings.add('Cue position settings are omitted.');
      let start, end;
      try {
        start = parseTime(match[1]);
        end = parseTime(match[2]);
      } catch (error) {
        fail(error.message);
      }
      if (end <= start) fail('End time must follow start time.');
      if (lines.some(line => line.includes('-->'))) fail('Separate captions with a blank line.');
      const text = lines.join('\n').trim();
      if (!text) fail('This caption has no text.');
      cues.push({ id: cues.length, start, end, text });
    }
    if (!cues.length) throw new Error('No captions found. Choose an SRT or WebVTT file.');
    cues.sort((a, b) => a.start - b.start);
    return { cues, warnings: [...warnings], format: webvtt ? 'vtt' : 'srt',
      duration: cues.reduce((last, cue) => Math.max(last, cue.end), 0) };
  }

  // Cuts are half-open intervals. Preserve silence by advancing the playhead
  // by the entire cut length, even when a cut contains no captions.
  function slice(cues, cuts, shift = 0) {
    if (!Number.isSafeInteger(shift) || Math.abs(shift) > MAX) {
      throw new Error('Shift must be a whole number of milliseconds.');
    }
    if (!cuts.length) throw new Error('Add at least one cut.');
    const joined = [];
    const clips = [];
    let duration = 0;
    for (const [index, cut] of cuts.entries()) {
      const { start, end } = cut;
      if (!checkTime(start) || !checkTime(end) || start >= end) {
        throw new Error('Cut ' + (index + 1) + ' needs an out point after its in point.');
      }
      if (!checkTime(duration + end - start)) throw new Error('Joined duration is too long.');
      const clip = [];
      for (const cue of cues) {
        const a = Math.max(start, cue.start + shift);
        const b = Math.min(end, cue.end + shift);
        if (a >= b) continue;
        const item = {
          id: cue.id, cut: index, start: a - start, end: b - start, text: cue.text,
          trimmed: a !== cue.start + shift || b !== cue.end + shift
        };
        clip.push(item);
        joined.push({ ...item, start: item.start + duration, end: item.end + duration });
      }
      clips.push(clip);
      duration += end - start;
    }
    return { joined, clips, duration };
  }

  function serialize(cues, format = 'srt') {
    if (!['srt', 'vtt'].includes(format)) throw new Error('Format must be srt or vtt.');
    const vtt = format === 'vtt';
    const stamp = time => clock(time, false, vtt ? '.' : ',');
    return (vtt ? 'WEBVTT\n\n' : '') + cues.map((cue, i) =>
      (vtt ? '' : (i + 1) + '\n') + stamp(cue.start) + ' --> ' + stamp(cue.end) +
      '\n' + cue.text + '\n').join('\n');
  }

  return { parseTime, clock, parse, slice, serialize };
})();

if (typeof module !== 'undefined') module.exports = CueSlice;
