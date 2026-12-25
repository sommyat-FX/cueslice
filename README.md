# CueSlice

**Keep subtitles in sync when you turn a long video into short clips.**

Suppose you move the best 15 seconds of an interview to the beginning of your edit. The original subtitles still point to the middle of the interview. CueSlice takes the cut times from your editor and moves the captions into the same order. You can export a single subtitle track for the finished video or separate files for each highlight.

It runs locally, even without an internet connection. No account, uploads or package installation are required.

## Try it in one minute

Open **`index.html`** in a modern browser after extracting the repository. The single-file build, **`CueSlice.html`**, works on its own.

1. The demo opens with 22 captions from a fictional morning ferry ride in Lagos. Three cuts are already selected.
2. Click **This cut** and select cut 02. Its first line, “At the jetty, the whole city changes.”, now starts at zero.
3. Click **Joined**. That line starts at 14 seconds, right after cut 01. Press the up arrow on cut 02 to make the line open the edit.
4. Click **Export** to download a joined track, the selected cut, or a ZIP of separate subtitle files.

With the original demo order, the result is **15 captions in 46.5 seconds**.

| Cut | Original in | Original out | Joined start | Length |
| --- | ---: | ---: | ---: | ---: |
| 01 | 00:02.000 | 00:16.000 | 00:00.000 | 14 s |
| 02 | 00:25.500 | 00:42.000 | 00:14.000 | 16.5 s |
| 03 | 00:52.500 | 01:08.500 | 00:30.500 | 16 s |

## Use your own subtitles

Open or drop a UTF-8 SRT or WebVTT file. Set **In** and **Out** to times in the original recording. Use seconds (`72.5`), minutes (`01:12.500`) or hours (`00:01:12.500`). Commas work as decimal separators too. Drag either edge of a selected cut for a rough trim, then enter exact times.

- **Add cut** creates a range after your current cut or at zero if you're already at the end. Reorder the rows to match your edit. Overlapping and repeated ranges are allowed.
- **Caption shift** adjusts the source before trimming. If the text appears 250 milliseconds early, enter `250`. A negative value advances it. The cut boundaries stay fixed, so extend the last out point if needed.
- **Scissors** mark captions shortened by a boundary. CueSlice knows when the caption appeared, but cannot tell which words were spoken before the cut. Click the caption and correct its text for that cut.
- **Save project** downloads a `.cueslice.json` file with the original subtitles, cuts, shift and text edits. Reopen it through **Open file**. Save before closing the page. The app has no automatic storage.

The timeline ends at the last subtitle by default. Enter a later out point to include trailing silence. Empty ranges add silence to the joined track and are skipped in separate-file ZIPs.

## Command line

Use Node.js 20 or newer for the optional CLI. Run from the repository root. No third-party dependencies are required.

```sh
node bin/cueslice.cjs examples/lagos.srt --cut 2..16 --cut 25.5..42 --cut 52.5..68.5 -o highlights.srt
```

Move a later scene to the beginning, advance the source captions 200 ms, and produce WebVTT.

```sh
node bin/cueslice.cjs examples/lagos.srt --cut 52.5..68.5 --cut 2..16 --shift -200 --format vtt -o opening.vtt
```

Omit `-o` to write to standard output. Use `-` for standard input. Diagnostics go to standard error. Existing output files are protected against overwrite. Without explicit cuts, the CLI keeps the full shifted track and clips times below zero.

## Timing and format limits

Times are integer milliseconds. A range includes its start and excludes its end. CueSlice intersects every shifted caption with each range, moves it to local time, then offsets it by the full duration of preceding cuts. Gaps stay intact, including cuts that contain no dialogue.

- CueSlice handles existing subtitles. It does not transcribe speech, edit video, infer cuts, or account for speed changes and crossfades.
- Use blank lines between cues. Caption text and inline markup are kept as text. Styling may render differently between players. Cue identifiers, positioning, WebVTT notes, header metadata, style blocks and regions are omitted. SRT numbers are regenerated.
- The editor accepts files up to 16 MiB and 100 cuts, with at most 1.5 million source caption and cut combinations. It displays long previews in batches of 100.
- The source subtitle text is included in saved projects. Share an exported subtitle file when you only want to share the chosen lines.

## Development

```sh
node --test
node scripts/build.cjs
```

The build embeds the sample, scripts and styles in `dist/CueSlice.html`. The source editor also runs directly from `index.html`. See [CONTRIBUTING.md](CONTRIBUTING.md) for the code map and manual checks.

## License

[MIT](LICENSE) © 2026 CueSlice contributors.
