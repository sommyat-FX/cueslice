#!/usr/bin/env node
'use strict';

const { readFileSync, writeFileSync } = require('node:fs');
const { parse, parseTime, slice, serialize } = require('../src/cueslice.js');

const help = [
  'Usage: cueslice FILE [--cut START..END]... [--shift MS] [--format srt|vtt] [-o FILE]',
  '',
  '  Times accept seconds, MM:SS.mmm or HH:MM:SS.mmm. Cuts follow argument order.',
  '  Shift applies to source subtitles before cutting. A positive value delays them.',
  '  With no cuts, keep the full shifted file. Output defaults to stdout and the input format.',
  '  Use - for standard input. -o creates a new file and refuses to overwrite an existing file.',
  '',
  '  cueslice examples/lagos.srt --cut 30..42 --cut 5..14 -o highlights.srt'
].join('\n');

function main(args) {
  if (args.includes('--help') || args.includes('-h')) return console.log(help);
  let input, output, format;
  let shift = 0;
  const cuts = [];
  while (args.length) {
    const flag = args.shift();
    const value = () => {
      if (!args.length) throw new Error('Missing value for ' + flag);
      return args.shift();
    };
    if (flag === '--cut') {
      const times = value().split('..');
      if (times.length !== 2) throw new Error('Cuts must use START..END.');
      cuts.push({ start: parseTime(times[0]), end: parseTime(times[1]) });
    } else if (flag === '--shift') {
      const raw = value();
      if (!/^[+-]?\d+$/.test(raw)) throw new Error('Use a whole number for --shift.');
      shift = Number(raw);
    } else if (flag === '--format') format = value();
    else if (flag === '-o' || flag === '--output') output = value();
    else if (flag.startsWith('-') && flag !== '-') throw new Error('Unknown option ' + flag);
    else if (input) throw new Error('Only one input file is supported.');
    else input = flag;
  }
  if (!input) throw new Error(help);
  const doc = parse(readFileSync(input === '-' ? 0 : input, 'utf8'));
  for (const warning of doc.warnings) console.error('Warning: ' + warning);
  if (!cuts.length) cuts.push({ start: 0, end: Math.max(1, doc.duration + shift) });
  const result = slice(doc.cues, cuts, shift);
  if (!result.joined.length) throw new Error('No captions fall inside your cuts.');
  const changed = result.joined.filter(cue => cue.trimmed).length;
  if (changed) console.error('Review ' + changed + ' caption(s) shortened at cut boundaries.');
  const text = serialize(result.joined, format ?? doc.format);
  if (output) writeFileSync(output, text, { flag: 'wx' });
  else process.stdout.write(text);
}

try { main(process.argv.slice(2)); }
catch (error) {
  console.error('cueslice: ' + error.message);
  process.exitCode = 1;
}
