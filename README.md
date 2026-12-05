# LyricFy

Lyrics for you: lyric videos and strobe visualizers, made entirely in the browser. Audio never leaves your device.

## Files

| File | What it does |
|---|---|
| `index.html` | The page layout and controls |
| `css/style.css` | All the styling |
| `js/core.js` | Shared setup: settings, audio playback, BPM and drop detection |
| `js/flash.js` | Flash mode visuals |
| `js/lyrics.js` | Lyrics mode: timing, tapping, .lrc/.srt import and the lyric animations |
| `js/autotime.js` | Auto-timing: matches what Whisper hears to your lyrics, line by line or word by word |
| `js/whisper-worker.js` | Runs the Whisper speech model in the background |
| `js/gate.js` | The passphrase screen |
| `js/app.js` | Ties it together: main loop, song loading, export, fonts, start-up |
| `manifest.webmanifest`, `icons/` | Let phones install it as an app (icons drawn by you) |
| `sw.js` | Makes it work offline after the first visit |
| `get-fonts.ps1` | Downloads the fonts into `fonts/` so nothing loads from Google |
| `fonts/` | Where the fonts go (empty until you run the script) |

## Set up

1. On Windows, right-click `get-fonts.ps1` and choose **Run with PowerShell**. It fills `fonts/` with 29 font files.
   If Windows blocks the script, run this once in PowerShell from this folder instead:
   `powershell -ExecutionPolicy Bypass -File .\get-fonts.ps1`
2. Upload everything in this folder to your GitHub repo, keeping the folder layout, and turn on GitHub Pages.
3. Open the site on your phone in Chrome, then use the menu and pick **Add to Home screen** or **Install app**.

Skipping step 1 is fine: the app then loads the fonts from Google instead.

## Updating

Edits to `index.html`, the CSS and the JS files show up on their own the next time the app is opened online.
If you add or rename files, list them in `SHELL` in `sw.js` and change `VERSION` (for example `v2` to `v3`).

The scripts must stay in the order they appear at the bottom of `index.html`, with `app.js` last.

## Auto-timing

In Lyrics mode, paste your lyrics and press **Auto-time lyrics**. Whisper (a free speech-recognition model)
runs on your own device. The first time, it downloads the model from Hugging Face (Base is smaller, Small is
more accurate) and the browser keeps it for next time. With no lyrics pasted, the button writes a rough draft instead.

- **Word by word** times every word, so the word-pop styles follow the real singing. **Lines only** just sets when each line starts.
- Uploading the **vocal stem** (the a cappella from your project) gives much better results than the full mix.
- Works best in Chrome or Edge on a computer. Phones can be slow or run out of memory, especially with Small.
- Downloaded .lrc files keep word-by-word timing, so you can re-import them later.

## Passphrase

The default is `bassdrop`. To change it, open the site with `#makehash` on the end of the address,
type a new passphrase, and paste the code it shows over the one next to `PASS_HASH` in `js/gate.js`.
