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
| `js/cover.js` | Cover mode: singers, their photos and colours, and who sings which line |
| `js/autotime.js` | Auto-timing: matches what Whisper hears to your lyrics, line by line or word by word |
| `js/whisper-worker.js` | Runs the Whisper speech model in the background |
| `js/vendor/mp4-muxer.js` | Small MIT-licensed library that packs the video and audio into a normal MP4 (mp4-muxer by Vanilagy) |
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

## Syncing the beat by hand

If the detected BPM or beat position is off, fix it in the **Track** section (works in both modes):

- Turn on **Click on every beat**, play the song, and listen. The click is preview only and is not recorded in exports.
- Press **Tap tempo** (or the **T** key) along with the beat for a few seconds. BPM and beat position are set from your taps.
- **Beat is here** snaps the grid to the beat that is playing right now.
- **Nudge the beat grid** moves every beat earlier or later (up to 300 ms) for fine tuning.
- The **÷2 / ×2** buttons fix half-speed or double-speed detection and keep the beat positions.

In Lyrics mode, **Beat reaction** (Style section) picks what makes the text and background pulse:
**On the beat grid** (default, follows the BPM and your sync), **Detected kicks** (the old live detector) or **Off**.
"Pulse every" lets it pulse on every beat, every 2nd or every 4th.

## Cover mode

For covers with more than one singer. Pick **how many singers** (1 to 6) and give each a name, a colour and a photo
(no photo gives a coloured circle with their initial). Paste and time your lyrics as usual, then tag every line with the
small coloured dots in the Timing list: tick one dot for a solo line, two or more for a line sung together.

- A line is drawn in its singer's colour. For a shared line the words are split between the singers' colours, in order.
- A singer's photo fades in when their line starts and fades out when it ends, and stays put between their back-to-back lines.
  Everyone singing at once shows side by side.
- Lines with no dot use the normal Style colours and show no photo.
- Everything else (animation styles, beat reaction, background, title intro, auto-timing, export) works the same as Lyrics mode.
  The "Cover card" background becomes the blurred cover in this mode, since the photos use that space.

## Exporting

**Export video** records in real time (keep the tab open and on screen) and saves a standard MP4: H.264 video at 60 fps and AAC audio,
which opens in Windows Photos, VLC, phones and WhatsApp. If the browser can't make that (it needs a recent Chrome or Edge),
it falls back to the browser's basic recorder, says so in the status line, and that file may not open everywhere.
When sending to WhatsApp, send it as a video, not a document.

## Passphrase

The default is `I Love Money`. To change it, open the site with `#makehash` on the end of the address,
type a new passphrase, and paste the code it shows over the one next to `PASS_HASH` in `js/gate.js`.
