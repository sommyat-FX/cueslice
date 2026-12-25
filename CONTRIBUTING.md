# Contributing to CueSlice

Try the demo in `index.html` before changing the editor. No package install is necessary.

## Reporting a timing issue

Include a few invented captions that reproduce the problem, your cut points in playback order, the shift in milliseconds, and the output times you expected. Remove personal dialogue or client names. A two-line example is usually enough.

## Working on the code

- `src/cueslice.js` handles timing, parsing and serialization. Both interfaces use it.
- `src/app.js` controls the editor. Keep caption text in text nodes so user markup never runs.
- `src/archive.js` writes UTF-8 ZIP files without external libraries.
- `src/style.css` and `index.html` define the layout.
- `bin/cueslice.cjs` implements the command-line interface. Reserve standard output for subtitles.
- `src/demo.js` is generated. Edit `examples/lagos.srt` and run the build to refresh it.

Keep times as integer milliseconds. A cut includes the in point and excludes the out point. Preserve silence when moving the joined playhead. Add a regression test for changes to these rules.

Run `node --test` and `node scripts/build.cjs` with Node.js 20 or later. For interface changes, open the generated HTML offline and check the following.

1. Drag a cut edge and confirm its numeric field and joined duration change.
2. Put the last cut first. Check both preview modes.
3. Edit a caption, save a project, and reopen it. Confirm the edit and cut order survive.
4. Export both formats and a ZIP. Check the first and last captions against the preview.
5. Check a narrow window and keyboard-only operation.

Describe the user-visible change and the checks you ran in your pull request. Contributions are covered by the project's MIT license.
