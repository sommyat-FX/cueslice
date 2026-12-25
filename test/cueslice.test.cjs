'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { readFileSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { parseTime, clock, parse, slice, serialize } = require('../src/cueslice.js');
const zip = require('../src/archive.js');

const source = '1\n00:00:01,000 --> 00:00:03,000\nFirst\nline\n\n2\n00:00:05,000 --> 00:00:08,500\nSecond\n';
const { cues } = parse(source);
const cut = (start, end) => ({start, end});
const times = c => [c.start, c.end, c.text, c.trimmed];

test('keep milliseconds across the hour boundary and long durations', () => {
  assert.equal(parseTime('60:00.001'), 3600001);
  assert.equal(parseTime('1:02:03,4'), 3723400);
  assert.equal(parseTime('0.005'), 5);
  assert.equal(clock(360000001), '100:00:00.001');
  for (const v of ['1:60', '0:99:00', '-1', '2.0035', '11:ab', '1e3', '']) {
    assert.throws(() => parseTime(v), Error);
  }
});

test('read UTF-8 BOM, CRLF, multiline text, cue identifiers and settings', () => {
  const doc = parse('\uFEFFWEBVTT\r\n\r\nNOTE skip\r\n\r\nspeaker-A\r\n00:00.150 --> 00:01.200 align:start\r\nẸ káàrọ̀!\r\nMorning ☀️');
  assert.equal(doc.duration, 1200);
  assert.equal(doc.cues[0].text, 'Ẹ káàrọ̀!\nMorning ☀️');
  assert.equal(doc.warnings.length, 2);
  assert.equal(doc.format, 'vtt');
});

test('reject missing separators, empty cues and reversed ranges', () => {
  assert.throws(() => parse(source.replace('\n\n', '\n')), /blank line/);
  assert.throws(() => parse('0 --> 1\n'), /no text/);
  assert.throws(() => parse('2 --> 1\ncaption'), /End time/);
  assert.throws(() => slice(cues, [cut(1000, 1000)]), /Cut 1/);
  assert.throws(() => slice(cues, []), /at least/);
});

test('half-open edges never create zero-duration captions', () => {
  const out = slice(cues, [cut(0,1000), cut(3000,5000), cut(8500,10000)]);
  assert.equal(out.duration, 4500);
  assert.deepEqual(out.clips, [[], [], []]);
});

test('reordering cuts preserves leading, trailing and entirely silent intervals', () => {
  const out = slice(cues, [cut(4500,9000), cut(3000,4000), cut(500,2500)]);
  assert.deepEqual(out.joined.map(times), [
    [500,4000,'Second',false], [6000,7500,'First\nline',true]
  ]);
  assert.deepEqual(out.clips[2].map(times), [[500,2000,'First\nline',true]]);
  assert.equal(out.duration, 7500);
});

test('repeated ranges produce independent output objects', () => {
  const out = slice(cues, [cut(1500,2000),cut(1500,2000)]);
  out.clips[0][0].text = 'edited';
  assert.equal(out.clips[1][0].text, 'First\nline');
  assert.equal(out.joined[1].start, 500);
  assert.equal(cues[0].text, 'First\nline');
});

test('apply shift before trimming, with no negative timestamps', () => {
  assert.deepEqual(slice(cues,[cut(0,3000)],-1500).joined.map(times), [[0,1500,'First\nline',true]]);
  assert.deepEqual(slice(cues,[cut(1000,3000)],500).joined.map(times), [[500,2000,'First\nline',true]]);
});

test('SRT and VTT round-trip text and preserve overlapping speakers', () => {
  const doc = parse('00:02.000 --> 00:04.500\nB\n\n00:00.001 --> 00:05.100\nA');
  for (const format of ['srt','vtt']) {
    const result = parse(serialize(doc.cues, format));
    assert.equal(result.format, format);
    assert.equal(result.duration, 5100);
    assert.deepEqual(result.cues.map(c => c.text), ['A','B']);
  }
  assert.equal(serialize(cues), source);
});

test('output stays in bounds across many subsecond cuts', () => {
  const cuts = Array.from({length:250}, (_, i) => cut(i*35, i*35+117));
  const out = slice(cues, cuts, -113);
  assert.equal(out.duration, 29250);
  for (const c of out.joined) {
    assert.ok(c.start >= c.cut*117 && c.end <= (c.cut+1)*117 && c.start < c.end);
  }
});

const cli = (args, input = source) => spawnSync(process.execPath,
  [path.resolve(__dirname, '../bin/cueslice.cjs'), ...args], {input, encoding:'utf8'});

test('CLI keeps output clean and sends review notices to stderr', () => {
  const r = cli(['-', '--cut', '5..7', '--format', 'vtt']);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, 'WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nSecond\n');
  assert.match(r.stderr, /Review/);
  assert.equal(cli(['-', '--cut', '3..5']).status, 1);
  assert.match(cli(['-', '--shift', '500']).stdout, /00:00:09,000/);
});

test('CLI refuses to overwrite files', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cueslice-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const file = path.join(dir, 'edit.srt');
  assert.equal(cli(['-', '-o', file]).status, 0);
  assert.equal(cli(['-', '-o', file, '--cut', '0..2']).status, 1);
  assert.equal(readFileSync(file, 'utf8'), source);
});

test('ZIP uses a standard CRC-32 for the known check string and rejects path entries', async () => {
  const blob = zip([{name:'test.srt',text:'123456789'}]);
  const view = new DataView(await blob.arrayBuffer());
  assert.equal(view.getUint32(14, true), 0xcbf43926);
  assert.throws(() => zip([{name:'../a.srt',text:'test'}]), /filename/);
});
