<img width="1600" height="1068" alt="WhatsApp Image 2026-12-23 at 12 01 08" src="https://github.com/user-attachments/assets/8e6b188a-16bc-4123-b9a5-8bc945208e93" /># 🎸 Little Notes Studio

Welcome to **Little Notes Studio**, a state-of-the-art interactive digital learning space designed to make learning the guitar easy, engaging, and playful! This web application is built entirely using vanilla frontend technologies, featuring realistic audio synthesis, microphone pitch detection, dynamic SVG rendering, and localized bilingual support.

---

## 📖 Project Background & Purpose

### Background
Learning the guitar is a beautiful journey, but beginners often face a steep learning curve. Setting up physical tuners, parsing through static chord diagrams, keeping up with scrolling song sheets, and practicing with monotonous beep metronomes can make early learning feel dry, fragmented, and intimidating. 

**Little Notes Studio** was created to solve this fragmentation. By uniting all essential guitar utility tools into a single, interactive, and visually rich digital studio, it transforms dry technical exercises into an engaging, gamified experience. It acts as a companion that simplifies theory and guides your ears and fingers in real-time.

### Purpose & Objectives
- **Accessibility & Simplicity**: Provide a free, no-install, browser-based suite of high-fidelity tools accessible to any aspiring guitarist.
- **Interactive Reinforcement**: Utilize dynamic visual overlays (SVG diagrams and real-time fretboard highlighting) paired with realistic audio plucks to build an intuitive connection between sight, touch, and sound.
- **Gamified Practice**: Keep practice sessions engaging through features like the Ear Training Quiz and friendly companion feedback from our mascot, Melo.
- **Accurate Utility**: Deliver highly reliable musical tools, including an optimized raw-audio tuner and an animated metronome, to support real physical guitar practice sessions.

---

## 🌟 Core Features

### 1. 🎯 Interactive Virtual Fretboard
- **Interactive Plucking**: Click on any fret to hear the corresponding string pitch instantly.
- **Scale Visualizer**: Highlight note patterns on the neck across different musical scales.
- **Chord Overlay**: Select standard chords to visually highlight exact finger positions.
- **Realistic Layout**: Spacings between fret wires are designed with logarithmic ratios to mirror a real guitar neck.

### 2. 📖 Dynamic Chord Dictionary
- **Vast Database**: Browse hundreds of guitar chords from basic open shapes to advanced dominant seventh extensions.
- **Dynamic SVG Rendering**: Chord diagrams are rendered on-the-fly as vector graphics with clear finger placement labels.
- **Multi-audio Playback**: Strum, arpeggiate, or pluck individual strings of the chord.
- **Bilingual Tips**: Each chord contains descriptive musical moods and practical playing tips in both English and Indonesian.


### 3. 🔁 Chord Progression Jam Looper
- **Iconic Progressions**: Practice over famous 4-chord progressions (e.g., *Pop 4-Chord*, *Stand By Me / 50s Ballad*, *Emotional Pop*, *Campfire Rock*).
- **Synchronized Audio Loops**: Generates seamless repeating backing tracks using the Karplus-Strong Web Audio synthesis engine.
- **Visual Bar Timeline**: Highlights the active chord and beat markers dynamically in real time.
- **Fretboard Sync**: Automatically displays finger placement on the virtual neck as each chord plays.

### 4. 🪕 Strumming Pattern Guide & Visualizer
- **Rhythm Mastery**: Clear visual guide for essential strumming patterns (*Island Strum, Pop/Folk Basic, Ballad, 3/4 Waltz*).
- **Real-Time Pulse Animation**: Arrow indicators (`↓`, `↑`, `—`) pulse and bounce in perfect synchrony with the metronome beat and subdivisions.
- **Contextual Song Tips**: Provides practical tips on which hit songs match each strumming rhythm.

### 3. 🎙️ Playful Guitar Tuner
- **Real-Time Microphone Tuner**: Tune your guitar strings using your device's microphone.
  - *High Sensitivity*: Powered by a time-domain **Autocorrelation Pitch Detection** algorithm.
  - *Unfiltered Audio*: Bypasses standard browser speech compressors (noise suppression, echo cancellation) to capture low-frequency raw acoustic waves.
  - *Noise Filtering*: Uses a Web Audio `BiquadFilterNode` low-pass filter (cutoff at 400Hz) to filter out room hiss and higher-order string harmonics for an extremely stable needle response.
- **Manual Reference Tuner**: Click on peg buttons to hear the target string pitch. Plays realistic repeating plucks every 2.2 seconds to simulate a guitarist tuning by ear.

### 4. 🎵 Practice Songs System
- **Auto-Scrolling Lyrics & Chords**: Practice playing along to popular songs with synced, scrolling chord overlays.
- **Tempo Control**: Speed up or slow down song playback speed to match your learning pace.
- **Integrated Metronome**: Toggle a synchronized click track to maintain rhythm.
- **Timbre Assist**: View the chord shapes used in the song dynamically in the side panel for quick reference.

### 5. ⏱️ Animated Metronome
- **Visual Beat Tracker**: A pulsing graphical metronome with a swinging ticker bar.
- **Time Signatures**: Toggle between 2/4, 3/4, 4/4, and 6/8 signatures.
- **Tap Tempo**: Tap along to automatically calculate and set the BPM.
- **Clean Audio Click**: Synthesizes woodblock-like accents for strong beats and generic clicks for weak beats.

### 6. 👂 Ear Training Quiz
- **Chord Sound Recognition**: A interactive quiz where users listen to a synthesized guitar chord and guess the correct name from multiple-choice options.
- **Difficulty Settings**: 
  - *Easy*: Basic open chords (C, G, E, Am, Em).
  - *Medium*: Intermediate shapes (adds D, F, Dm).
  - *Hard*: The full database of 11 chord keys.
- **Smart Shuffling**: Generates a unique pool of 5 non-repeating chord questions at the start of each round.
- **Mascot Speech Bubble**: Features **Melo**, a cute mascot that gives real-time animated support (Clapping on correct answers, Thinking on questions or incorrect attempts).

### 7. 🤖 Melo AI Chatbot
- **Integrated Assistant**: Chat with **Melo**, the Studio's mascot, in the top right sidebar drawer.
- **Gemini API Powered**: Ask any guitar-related or musical questions and get instant, smart, and friendly answers.

### 8. 🖼️ Quotes Slideshow Banner
- **Split-Layout Banner**: A premium, responsive banner at the bottom of the dashboard.
- **Cross-fading Photos**: Cycles through 5 high-resolution guitar background images on the right with a `1.2s` fade transition.
- **Gradient Overlay Blend**: Blends the photo's left edge seamlessly into the dark background using a smooth linear gradient.
- **Bilingual Motivation**: Displays randomly cycling quotes about music and practice on the left, translated instantly in both languages.

---

## 🛠️ Technology Stack & Implementations

- **Markup & Layout**: Semantic HTML5 structures.
- **Design System**: Vanilla CSS3 using custom properties (Variables), flexible Grid/Flexbox layouts, glassmorphic panels, keyframe animations, and custom scrollbars. Fully responsive across desktop, tablet, and mobile browsers.
- **Logic**: ES6+ Javascript.
- **Web Audio API**:
  - *Karplus-Strong String Synthesis*: Synthesizes realistic acoustic guitar string plucks on-the-fly by filling a buffer with initial white noise and feedback-looping it through a low-pass averaging delay filter. Used for chord strums, fretboard plucks, manual tuner references, and ear training sounds.
  - *Reference Oscillators*: Custom click/accent sound generators.
- **i18n Translation Engine**: Dynamic client-side routing that parses `data-i18n` tags, instantly translating page titles, descriptions, menus, dialogue boxes, and placeholders between **English (EN)** and **Indonesian (ID)** without page reloads.

---

## 📁 File Structure

```text
├── index.html            # Main SPA layout, views, and modals
├── style.css             # Unified stylesheet (Design tokens, components, responsive styles)
├── app.js                # Application logic (Audio engine, quiz, tuner, routing, translations)
├── assets/
│   ├── pictures/         # Slideshow backgrounds (background_1.jpg to background_4.jpg)
│   ├── mascot/           # Melo mascot renders (MELO-BOUNCING, MELO-THINKING, MELO-CLAPPING)
│   └── audio/            # Static sound assets (if any)
├── .env                  # Configuration variables
└── README.md             # Project documentation (this file)
```

---

## 🚀 How to Run Locally

Since the project is built purely as a static frontend application, you do not need any compilation steps or servers to run it.

### Method 1: Direct File Launch
Double-click `index.html` or drag and drop it into any modern web browser.

### Method 2: Local Static Server (Recommended)
To ensure microphone permissions (`getUserMedia`) function correctly without browser security restrictions, launch a local HTTP server:

**Using Python:**
```bash
python -m http.server 8000
```
Then open your browser and navigate to `http://localhost:8000`.

**Using Node.js (http-server):**
```bash
npx http-server -p 8000
```
Then open your browser and navigate to `http://localhost:8000`.

---

## 🐛 Known Issues & Limitations

- **AI Chatbot Lyric & Chord Alignment**:
  - *Issue*: When requesting specific song chords and lyrics from the **Melo AI Chatbot**, the bracketed chord symbols (e.g., `[C]`, `[G]`) may sometimes align slightly off-center from the exact lyric syllable, or lyrics may have minor spacing/text variations.
  - *Cause*: This is due to the natural text-generation limitations of LLM APIs (Gemini API) which generate characters sequentially and occasionally struggle with precise monospaced whitespace formatting for vertical lyric-chord placement.
  - *Workaround*: Cross-reference with the static chord database or use the structured layouts inside the **Practice Songs** section for 100% accurate guides.

---

## 🧡 Meet Melo, your Mascot!
**Melo** is a friendly musical note mascot that accompanies you throughout your learning journey:
- **Chatbot Icon**: Displays a cute bouncing Melo (`MELO-BOUNCING.png`) ready to answer your questions.
- **Quiz Companion**: Thinks along with you (`MELO-THINKING.png`) and claps to celebrate your score (`MELO-CLAPPING.png`) with a speech bubble saying *"I'm proud of you!"* / *"Aku bangga padamu!"*.

## Credits & Asset Sources

- **Logo & Mascot (Melo):** Original work created by Queensya.
- **Stock Images:** Sourced from [Pixabay](https://pixabay.com/) under the [Pixabay Content License](https://pixabay.com/service/license-summary/).

| Asset File | Source | Link |
| :--- | :--- | :--- |
| `pixabay_1.jpg` | Pixabay | [Photo Page](https://pixabay.com/photos/guitar-studying-playing-showing-3957586/) |
| `pixabay_2.jpg` | Pixabay | [Photo Page](https://pixabay.com/photos/guitar-player-music-guitarist-5043613/) |
| `pixabay_3.jpg` | Pixabay | [Photo Page](https://pixabay.com/photos/guitar-guitarist-man-music-1853661/) |
| `pixabay_4.jpg` | Pixabay | [Photo Page](https://pixabay.com/photos/guitar-guitarist-music-756326/) |
| `pixabay_5.jpg` | Pixabay | [Photo Page](https://pixabay.com/photos/guitar-music-acoustic-guitar-1836655/) |
