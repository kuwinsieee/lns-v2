<img width="1600" height="1068" alt="WhatsApp Image 2026-12-23 at 12 01 08" src="https://github.com/user-attachments/assets/8e6b188a-16bc-4123-b9a5-8bc945208e93" />

# 🎸 Little Notes Studio

Welcome to **Little Notes Studio**, an interactive, minimalist, and warm digital guitar studio designed to make learning the guitar clear, engaging, and accessible to everyone. Built with **Vanilla HTML5, CSS3, and ES6+ JavaScript** paired with a lightweight **Vercel Serverless Function** (`/api/chat`), it combines real-time Karplus-Strong audio synthesis, microphone pitch detection, dynamic SVG chord diagrams, Indonesian traditional & classic practice songs, bilingual localization (EN/ID), and a resilient AI guitar tutor (**Melo**).

---

## 📖 Project Background & Purpose

### Background
Beginners learning the guitar often struggle because their tools are fragmented: separate clip-on tuners, static chord charts, unaligned lyric sheets, and monotonous beeping metronomes. **Little Notes Studio** unifies all essential practice tools into one calm, focused, browser-based studio so learners can connect **sight, touch, rhythm, and ear** in a single workspace—with zero installations.

### Objectives
- **Zero-Barrier Accessibility**: Free, browser-based, lightweight, and responsive across desktop, tablet, and mobile.
- **Multi-Sensory Learning**: Combine interactive visual overlays (fretboard & SVG diagrams) with synthesized acoustic guitar audio.
- **Cultural Inclusion**: Include beginner-friendly Indonesian traditional folk songs alongside classic practice pieces, with instant English/Indonesian switching.
- **Production-Grade Reliability**: Protect API credentials server-side on Vercel and keep the AI tutor responsive through multi-model failover and offline fallback.

---

## 🌟 Core Features & How Each System Works (Technical Deep-Dive)

> This section explains **what each feature does** and **how it works under the hood**—useful both as technical documentation and as a quick study guide for Q&A.

### 1. Virtual Fretboard (`renderFretboard`, `applyFretboardHighlights`)
- **What it does**: An interactive 6-string, 12-fret guitar neck where users can pluck any note, highlight musical scales, or visualize exact chord fingerings with color-coded root notes.
- **How the system works**:
  - **Dynamic Grid Generation**: Instead of a static image, JavaScript generates 6 string lines (varying thickness from high `e` to low `E`), 12 fret wires spaced with a quadratic narrowing formula (`7 + f * 7.5 - f * f * 0.15`) to mimic a real guitar neck, and inlay dots at frets 3, 5, 7, 9, and 12.
  - **Interactive Note Buttons**: At every string × fret intersection (6 × 13 = 78 positions, including open strings), JS places a transparent `<button class="fret-note-button">` tagged with `data-string`, `data-fret`, and `data-note` (calculated via modulo-12 chromatic indexing in `getNoteNameAtFret()`).
  - **Audio Synthesis (No MP3 Files!)**: Clicking a fret computes the exact mathematical frequency using equal temperament (`openFreq * 2^(fret/12)`) and feeds it to the **Karplus-Strong plucked-string synthesizer** (`getPluckBuffer` + Web Audio API)—filling a short buffer with white noise and running a decaying low-pass averaging feedback loop to produce realistic acoustic plucks on the fly.

### 2. Dynamic Chord Dictionary (`CHORDS_DB`, `drawChordDiagram`)
- **What it does**: Interactive library of **37 guitar chords** across 4 categories (Major, Minor, Dominant/Maj7/m7, and Suspended Sus2/Sus4) with finger numbers, mood tags, bilingual tips, Strum/Arpeggiate playback, and one-click *"Show on Fretboard"*.
- **How the system works**:
  - Each chord in `CHORDS_DB` stores `{ name, mood_id, mood_en, frets: [6..1], fingers: [6..1], tips_id, tips_en }`.
  - `drawChordDiagram(chord, targetSvg)` creates pure **SVG vector elements** dynamically (`<line>`, `<circle>`, `<text>`)—automatically shifting the starting fret label (`3fr`, `4fr`, etc.) for higher bar chords, marking muted strings (`X`) and open strings (`O`), and rendering finger numbers inside orange dots.
  - The same function is reused across both the Chord Dictionary and the Chord Shape Quiz.

### 3. Guitar Tuner — Microphone Autotune & Manual Reference (`autoCorrelate`, `startMicTuner`)
- **What it does**: Tunes physical guitars in real time via the device microphone (showing note, Hz, cent deviation, and an animated dial needle) or by ear using continuous reference string tones (`E2–A2–D3–G3–B3–E4`).
- **How the system works**:
  - **Raw Audio Capture**: Calls `navigator.mediaDevices.getUserMedia` with `echoCancellation: false`, `noiseSuppression: false`, and `autoGainControl: false` so browser voice filters don't erase low guitar fundamentals (like 82.41 Hz on String 6).
  - **Noise Filtering**: Routes microphone audio through a Web Audio `BiquadFilterNode` low-pass filter (`400 Hz`) to strip ambient hiss and upper harmonics.
  - **Autocorrelation Pitch Detection**: Analyzes the time-domain waveform from an `AnalyserNode` using autocorrelation to find the fundamental period, converts frequency to nearest musical note + cents deviation (`1200 * log2(freq / targetFreq)`), and applies smoothing + an in-tune lock so the needle stays steady.

### 4. Practice Songs & Auto-Scrolling Chord Sheet (`SONGS_DB`, `parseSongSheet`)
- **What it does**: Play-along song sheets with clickable floating chords, adjustable BPM tempo slider, optional metronome click, mini SVG chord reference cards at the bottom, and search filtering.
- **Song Repertoire**:
  - **Indonesian Traditional Folk Songs** (in beginner-friendly Key of C — `C, F, G`): *Gundul-Gundul Pacul* (Central Java), *Ampar-Ampar Pisang* (South Kalimantan), and *Rasa Sayange* (Maluku).
  - **Classics**: *Twinkle Twinkle Little Star*, *Happy Birthday*, and *Ode To Joy*.
- **How the system works**:
  - **Token-Based Parser (`parseSongSheet`)**: Uses a regex tokenizer (`/\[[A-G][a-zA-Z0-9#]*\]|\s+|[^\s\[\]]+/g`) to separate bracketed chords (`[C]`), natural spaces (preserved as text nodes so words never merge), and lyric words. Each chorded word is wrapped in a `position: relative; display: inline-block` container with a `padding-top` pocket where the clickable `<span class="chord-anchor">` floats via `position: absolute; top: 0; left: 0`.
  - **Tempo-Synced Scrolling**: Calculates beat duration (`60 / BPM`) and smoothly highlights & scrolls each lyric line every 4 beats while optionally scheduling precision Web Audio metronome clicks.

### 5. Visual Metronome & Strumming Pattern Visualizer (`metroScheduler`, `renderStrummingArrows`)
- **What it does**: Precision audio-visual metronome (40–240 BPM, 2/4, 3/4, 4/4, 6/8, Woodblock/Beep/Hi-hat sounds, Tap Tempo) synced with an interactive **Strumming Pattern Guide** (*Island Strum, Pop/Folk, Ballad, 3/4 Waltz, Steady 4 Down*).
- **How the system works**:
  - **Lookahead Web Audio Clock**: Instead of relying solely on jittery `setInterval`, `metroScheduler()` schedules Web Audio oscillator/noise clicks ahead of time on `audioCtx.currentTime` for rock-solid musical timing.
  - **Subdivision Sync**: Each beat triggers `updateStrummingAnimation()`, lighting up downbeats (`1, 2, 3, 4`) and half-beat upstrokes (`&`) in sync with the active BPM.
  - **Tap Tempo**: Measures time intervals between consecutive taps and averages them into an instant BPM reading.

### 6. Chord Progression Jam Looper (`LOOPER_PRESETS`, `tickLooper`)
- **What it does**: Located directly on the Dashboard—plays repeating 4-bar chord progressions (*Pop 4-Chord, Cheerful Pop, Sad Pop, Acoustic Rock, Warm Lofi*) in Strum or Arpeggio style with adjustable BPM so learners can jam along on a real guitar.
- **How the system works**:
  - Cycles across 4 bar cards (4 beats per bar), lighting up active chord cards and beat dots in real time while triggering Karplus-Strong chord synthesis on beat 1 of each bar and syncing the chord dropdown on the Virtual Fretboard.

### 7. Quiz Arena — Ear Training & Chord Shape Quiz (`EAR_POOLS`, `initShapeQuiz`)
- **What it does**: Dual-mode gamified arena training **both auditory memory (Ear Training)** and **visual muscle memory (Chord Shape Quiz)** across 3 difficulty tiers (*Easy, Medium, Hard*) with 5 non-repeating questions per round and animated **Melo** mascot reactions.
- **How the system works**:
  - Draws 5 unique chords from the chosen difficulty pool in `EAR_POOLS` (up to all 37 chords on Hard) and generates 3 random distractors per question.
  - *Ear Training* plays the synthesized chord via Karplus-Strong; *Chord Shape Quiz* renders a mystery nameless SVG diagram via `drawChordDiagram(chord, shapeQuizSvg)`.

### 8. Melo AI Chatbot — Secure Serverless Proxy & Plan A/B/C Resilience (`api/chat.js`, `askGemini`)
- **What it does**: A friendly, feature-aware AI guitar tutor accessible from the animated *"Talk to Melo"* header button—supports multi-turn conversation memory, strict English/Indonesian language matching, clean Markdown formatting, and built-in feature guidance.
- **How the system works**:
  - **Zero Client-Side Key Exposure**: In production on Vercel, the browser sends `{ prompt, history }` to our own serverless endpoint **`POST /api/chat`** ([api/chat.js](api/chat.js)). The server reads `process.env.GEMINI_API_KEY` from Vercel Environment Variables and forwards the request to Google Gemini—the API key is **never visible in browser DevTools or GitHub**.
  - **3-Tier Failover Architecture (Plan A → Plan B → Plan C)**:
    - **Plan A (Fast Primary)**: Calls `gemini-3.5-flash-lite` (9s timeout + 1× 500ms retry on transient `503` spikes).
    - **Plan B1 & B2 (Cloud Failover)**: Automatically switches to `gemini-flash-latest` (12s timeout), and if still busy, runs live model auto-discovery (`GET /v1beta/models`) within a strict 26-second total budget (safely under Vercel's `maxDuration: 30` in [vercel.json](vercel.json)).
    - **Plan C (Graceful Offline Fallback)**: If all cloud models or internet connections fail, the frontend smoothly switches to an enriched bilingual local tutor (`getMockMeloResponse`) so Melo never crashes or gets stuck loading (`isMeloSending` lock + `try/finally` cleanup).
  - **Multi-Turn Context & XSS-Safe Markdown**: Stores the last 12 turns in `meloChatHistory` so Melo remembers ongoing context without repeating welcome greetings, and renders headings, dividers, bullets, and monospace chord blocks safely via `parseMarkdown()`.

### 9. Bilingual i18n Engine & Quotes Slideshow Banner (`TRANSLATIONS`, `applyLanguage`, `initQuotesSlideshow`)
- **How it works**: Dynamically translates all `[data-i18n]` elements, placeholders, dropdown options, and quotes between English (`EN`) and Indonesian (`IN`) without reloading the page, persisting the choice in `localStorage`. The bottom banner cross-fades 4 Pixabay guitar photos every 4 seconds behind a smooth dark linear gradient.

---

## 🎨 Design System & Recent Upgrades (Dec 21–25, 2026)

### Visual & UI Redesign
- **Warm Minimalist Studio Aesthetic**: Transitioned from the earlier thick-bordered playful style (archived safely in `backup_before_ui_redesign/`) to a calm, adult, editorial studio interface while preserving the exact core palette (`#F0371B` Terracotta, `#E8752F` Warm Orange, `#F2A36F` Peach, `#F2B84B` Gold, `#879477` Sage, `#5A3428` Warm Brown, `#FFF8ED` Cream, `#292522` Charcoal).
- **Typography & Warm Refinement**: Upgraded to **`Fraunces`** (editorial display serif) + **`DM Sans`** (clean UI sans with `tabular-nums`), warm `#FFFAF3` card surfaces, higher-contrast labels (`--label-ink`), crisp inline SVG icons, subtle terracotta accents (top header/footer bars, 6-string guitar line ornament), and a gentle 2-second shake animation on *"Talk to Melo"*.
- **Hero & Banner Framing**: Updated the Hero Card to `pixabay_5.jpg` with viewport-aware height (`clamp(350px, calc(100vh - 140px), 460px)`) and multi-stop smooth gradient easing; unified the Quotes Banner slides to `pixabay_1`–`pixabay_4.jpg` with `background-size: cover` and tuned focal points.
- **Footer & Credits**: Updated footer credits to *"Stock images via Pixabay"* and *"Logo & Melo mascot by Queensya"*.

### Content, Localization & AI Upgrades (Last 2 Days: Dec 23–25, 2026)
- **Indonesian Traditional Songs**: Replaced 3 western songs with *Gundul-Gundul Pacul*, *Ampar-Ampar Pisang*, and *Rasa Sayange* with melody-verified chords.
- **Bilingual Looper Dropdown**: Localized all 5 chord progression options for `IN` ↔ `EN` and removed the redundant placeholder option.
- **Secure Vercel Migration**: Created [api/chat.js](api/chat.js) + [vercel.json](vercel.json), secured `.gitignore`, cleaned old hardcoded keys, and added seamless local Live Server fallback via `config.env`.
- **Melo AI Reliability & UX Overhaul**:
  - Upgraded to `gemini-3.5-flash-lite` → `gemini-flash-latest` failover chain + auto-discovery + `maxOutputTokens: 4096` (fixing truncated replies).
  - Enforced **Rule #1 Strict Language Matching** (English prompts always get 100% English replies) and **Feature-Aware Routing** (never recommends downloading external apps when built-in tools exist).
  - Added **Multi-Turn Conversation Memory** (`meloChatHistory`) + **Rule #7** to stop repeated welcome greetings on follow-up turns.
  - Upgraded `parseMarkdown()` to cleanly render `###` headings, `---` dividers, and bullet lists.
  - Added double-send lock, 28s frontend timeout guard, and enriched bilingual Plan C offline fallback so Melo can never get stuck.

---

## 📁 File Structure

```text
├── index.html                 # Main SPA layout, sections, drawers, and footer
├── style.css                  # Warm minimalist design system, responsive styles & animations
├── app.js                     # Core frontend logic (Audio engine, tuner, quizzes, i18n, Melo client)
├── api/
│   └── chat.js                # Vercel Serverless Function (secure Gemini proxy + Plan A/B failover)
├── vercel.json                # Serverless function timeout config (maxDuration: 30s)
├── .gitignore                 # Protects .env, .env.local, config.env, and .vercel from Git
├── config.env.example         # Template for local Live Server API key testing
├── assets/
│   ├── pictures/              # Hero & slideshow photography (Pixabay stock images)
│   ├── mascot/                # Original logo & Melo mascot art by Queensya
│   └── audio/                 # Optional static audio assets
├── backup_original/           # Snapshot of original version before new features
├── backup_before_ui_redesign/ # Snapshot of previous playful UI right before minimalist redesign
├── README.md                  # English documentation (this file)
└── README_ID.md               # Indonesian documentation
```

---

## 🚀 Running Locally & Deploying to Vercel

### Local Development
- **Option 1 — Full Vercel Simulation (Recommended, tests `/api/chat` locally):**
  ```bash
  npm i -g vercel
  vercel login
  vercel link
  vercel env pull .env.local
  vercel dev
  ```
  Open `http://localhost:3000`.
- **Option 2 — VS Code Live Server (Fast UI & Local Dev):**
  Create a local `config.env` file (ignored by Git) containing `GEMINI_API_KEY=your_key_here`, then click **Go Live** in VS Code.

### Deploying to Vercel
1. Push the repository to GitHub (`config.env` and `.env` are automatically ignored).
2. Import the repository on **[vercel.com](https://vercel.com)** with **Framework Preset: Other**.
3. Under **Project Settings → Environment Variables**, add:
   - `GEMINI_API_KEY` = your Google AI Studio API key.
   - *(Optional)* `GEMINI_MODEL` = override default primary Gemini model.
4. Click **Deploy**—every future `git push` triggers an automatic redeploy.

---

## 🧡 Credits & Asset Sources

- **Design, Code, Logo & Mascot (Melo):** Original work created by **Queensya** (Little Notes Studio).
- **Stock Images:** Sourced from [Pixabay](https://pixabay.com/) under the [Pixabay Content License](https://pixabay.com/service/license-summary/).

| Asset File | Source | Link |
| :--- | :--- | :--- |
| `pixabay_1.jpg` | Pixabay | [Photo Page](https://pixabay.com/photos/guitar-studying-playing-showing-3957586/) |
| `pixabay_2.jpg` | Pixabay | [Photo Page](https://pixabay.com/photos/guitar-player-music-guitarist-5043613/) |
| `pixabay_3.jpg` | Pixabay | [Photo Page](https://pixabay.com/photos/guitar-guitarist-man-music-1853661/) |
| `pixabay_4.jpg` | Pixabay | [Photo Page](https://pixabay.com/photos/guitar-guitarist-music-756326/) |
| `pixabay_5.jpg` | Pixabay | [Photo Page](https://pixabay.com/photos/guitar-music-acoustic-guitar-1836655/) |

