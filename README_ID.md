# 🎸 Little Notes Studio (Bahasa Indonesia)

Selamat datang di **Little Notes Studio**, ruang belajar gitar digital yang hangat, minimalis, dan interaktif agar siapa saja bisa belajar gitar secara terarah dan menyenangkan. Aplikasi ini dibangun dengan **Vanilla HTML5, CSS3, dan ES6+ JavaScript** dipadukan dengan **Vercel Serverless Function** (`/api/chat`), menghadirkan sintesis suara gitar *Karplus-Strong* real-time, deteksi nada mikrofon, diagram chord SVG dinamis, lagu daerah Indonesia & klasik, dukungan dwibahasa penuh (ID/EN), serta tutor AI gitar (**Melo**).

---

## 📖 Latar Belakang & Tujuan Proyek

### Latar Belakang
Pemula yang baru belajar gitar sering kesulitan karena alat latihannya terpisah-pisah: tuner fisik sendiri, buku diagram chord statis, lirik yang tidak sejajar dengan chord, dan metronom "bip" yang membosankan. **Little Notes Studio** menyatukan semua alat latihan penting ke dalam satu studio berbasis browser yang tenang dan fokus—menghubungkan **mata, jari, ritme, dan pendengaran** tanpa perlu instalasi aplikasi apa pun.

### Tujuan Utama
- **Aksesibilitas Tanpa Batas**: Gratis, ringan, langsung jalan di browser desktop, tablet, maupun ponsel.
- **Pembelajaran Multi-Indera**: Memadukan visual interaktif (fretboard & diagram SVG) dengan sintesis suara gitar akustik real-time.
- **Konten Budaya Lokal & Dwibahasa**: Menyediakan lagu daerah Indonesia ramah pemula berdampingan dengan lagu klasik, serta perpindahan bahasa Indonesia/Inggris instan.
- **Keamanan & Keandalan Produksi**: Menyembunyikan API Key di sisi server Vercel dan menjaga chatbot AI tetap responsif melalui sistem *failover* Plan A/B/C.

---

## 🌟 Fitur Utama & Cara Kerja Sistem (Panduan Baca Ulang / Q&A)

> Bagian ini merangkum **fungsi tiap fitur** sekaligus **cara kerja sistem di balik layarnya** supaya mudah dibaca ulang sebelum presentasi atau sesi tanya-jawab dengan juri.

### 1. Virtual Fretboard (`renderFretboard`, `applyFretboardHighlights`)
- **Fungsi**: Leher gitar virtual 6 senar × 12 fret untuk memetik nada langsung, melihat pola tangga nada (*scale*), dan menyorot posisi jari chord beserta nada akarnya (*root note*).
- **Cara kerja sistemnya**:
  - **Dibangun dinamis lewat JavaScript**: Bukan gambar statis—JS menggambar 6 garis senar (ketebalan meningkat dari senar 1 ke senar 6), 12 kawat fret dengan rumus jarak menyempit (`7 + f * 7.5 - f * f * 0.15`) agar menyerupai gitar asli, serta titik inlay di fret 3, 5, 7, 9, dan 12.
  - **Grid Tombol Interaktif**: Di setiap pertemuan senar × fret (6 × 13 = 78 posisi termasuk senar terbuka), JS menaruh `<button class="fret-note-button">` transparan dengan atribut `data-string`, `data-fret`, dan `data-note` (dihitung dengan indeks kromatik modulo-12 di `getNoteNameAtFret()`).
  - **Sintesis Suara Tanpa File MP3**: Saat diklik, frekuensi nada dihitung secara matematis (`openFreq * 2^(fret/12)`) lalu disintesis langsung oleh **algoritma Karplus-Strong** (`getPluckBuffer` via Web Audio API)—mengisi buffer singkat dengan *white noise* lalu menyaringnya lewat loop *low-pass delay* sehingga menghasilkan petikan gitar akustik yang realistis secara instan.

### 2. Kamus Chord Dinamis (`CHORDS_DB`, `drawChordDiagram`)
- **Fungsi**: Pustaka interaktif berisi **37 chord gitar** dalam 4 kelompok (Mayor, Minor, Dominant/Maj7/m7, dan Suspended Sus2/Sus4) lengkap dengan nomor jari, nuansa suasana, tips dwibahasa, tombol *Strum* / *Arpeggiate*, serta *"Tampilkan di Fretboard"*.
- **Cara kerja sistemnya**:
  - Setiap chord di `CHORDS_DB` menyimpan `{ name, mood_id, mood_en, frets: [6..1], fingers: [6..1], tips_id, tips_en }`.
  - `drawChordDiagram(chord, targetSvg)` menggambar grafis vektor **SVG secara real-time** (`<line>`, `<circle>`, `<text>`), otomatis menggeser label fret awal (`3fr`, `4fr`, dst.) untuk *bar chord* tinggi, memberi tanda senar mati (`X`) dan senar terbuka (`O`), serta menampilkan nomor jari di dalam titik oranye.
  - Fungsi SVG yang sama dipakai ulang (*reusable*) oleh Kamus Chord dan Chord Shape Quiz.

### 3. Guitar Tuner — Mikrofon Autotune & Nada Referensi (`autoCorrelate`, `startMicTuner`)
- **Fungsi**: Menyetem gitar asli secara real-time lewat mikrofon perangkat (menampilkan nada, Hz, penyimpangan *cents*, dan jarum dial) atau secara manual lewat bunyi referensi standar (`E2–A2–D3–G3–B3–E4`).
- **Cara kerja sistemnya**:
  - **Audio Mentah (Raw Audio)**: Memanggil `getUserMedia` dengan mematikan `echoCancellation`, `noiseSuppression`, dan `autoGainControl` agar kompresor suara percakapan browser tidak meredam frekuensi rendah gitar (seperti 82,41 Hz pada senar 6).
  - **Filter Kebisingan**: Melewatkan sinyal mikrofon melalui Web Audio `BiquadFilterNode` (*low-pass filter* `400 Hz`) untuk membuang desis ruangan dan harmonik tinggi.
  - **Algoritma Autocorrelation**: Menganalisis gelombang domain waktu dari `AnalyserNode` untuk mencari periode dasar getaran senar, menghitung selisih nada dalam satuan *cents* (`1200 * log2(freq / targetFreq)`), lalu menerapkan perataan (*smoothing*) dan *in-tune lock* agar jarum stabil.

### 4. Lagu Latihan & Lirik Chord Bergulir (`SONGS_DB`, `parseSongSheet`)
- **Fungsi**: Latihan bermain lagu dengan simbol chord melayang yang bisa diklik, slider pengatur tempo (BPM), klik metronome opsional, kartu mini diagram SVG chord di bagian bawah, dan kolom pencarian lagu.
- **Daftar Lagu**:
  - **Lagu Daerah Indonesia** (kunci C ramah pemula — `C, F, G`): *Gundul-Gundul Pacul* (Jawa Tengah), *Ampar-Ampar Pisang* (Kalimantan Selatan), dan *Rasa Sayange* (Maluku).
  - **Lagu Klasik**: *Twinkle Twinkle Little Star*, *Happy Birthday*, dan *Ode To Joy*.
- **Cara kerja sistemnya**:
  - **Parser Berbasis Token (`parseSongSheet`)**: Menggunakan regex tokenizer (`/\[[A-G][a-zA-Z0-9#]*\]|\s+|[^\s\[\]]+/g`) untuk memisahkan chord berkurung siku (`[C]`), spasi alami (disimpan sebagai *text node* agar antar kata tidak pernah menempel), dan kata lirik. Setiap kata ber-chord dibungkus `span.song-chunk` (`position: relative; display: inline-block; padding-top: 1.8rem`) dengan tombol chord `span.chord-anchor` yang melayang tepat di atasnya (`position: absolute; top: 0; left: 0`).
  - **Gulir Otomatis Sinkron Tempo**: Menghitung durasi ketukan (`60 / BPM`) untuk menyorot dan menggulir baris lirik tiap 4 ketukan sambil menjadwalkan bunyi tik metronome bila diaktifkan.

### 5. Visual Metronome & Panduan Pola Genjrengan (`metroScheduler`, `renderStrummingArrows`)
- **Fungsi**: Metronom visual-audio presisi (40–240 BPM, birama 2/4, 3/4, 4/4, 6/8, suara Woodblock/Beep/Hi-hat, Tap Tempo) yang terhubung langsung dengan **Strumming Pattern Visualizer** (*Island Strum, Pop/Folk, Ballad, 3/4 Waltz, Steady 4 Down*).
- **Cara kerja sistemnya**:
  - **Lookahead Web Audio Scheduler**: Alih-alih mengandalkan `setInterval` yang mudah meleset, `metroScheduler()` menjadwalkan bunyi klik ke jam perangkat keras `audioCtx.currentTime` sehingga tempo sangat presisi.
  - **Sinkronisasi Panah Genjrengan**: Setiap ketukan memicu `updateStrummingAnimation()` untuk menyalakan panah ketukan turun (`1, 2, 3, 4`) dan setengah ketukan naik (`&`) sesuai BPM aktif.
  - **Tap Tempo**: Menghitung rata-rata selisih waktu antar ketukan tombol untuk menentukan BPM secara otomatis.

### 6. Chord Progression Jam Looper (`LOOPER_PRESETS`, `tickLooper`)
- **Fungsi**: Terletak di Dashboard—memutar 5 progresi chord populer 4 birama (*Pop 4-Chord, Pop Ceria, Pop Sendu, Rock Akustik, Lofi Hangat*) dalam gaya *Strum* atau *Arpeggio* dengan pengatur tempo agar pengguna bisa jamming langsung memakai gitar aslinya.
- **Cara kerja sistemnya**:
  - Menjalankan siklus 4 kartu birama (4 ketukan/birama), menyorot kartu aktif dan titik ketukan (*beat dots*) secara real-time, memutar sintesis Karplus-Strong pada ketukan ke-1 setiap birama, serta menyinkronkan pilihan chord di Virtual Fretboard.

### 7. Quiz Arena — Ear Training & Chord Shape Quiz (`EAR_POOLS`, `initShapeQuiz`)
- **Fungsi**: Arena kuis dua mode yang melatih **memori pendengaran (Ear Training)** sekaligus **memori visual bentuk jari (Chord Shape Quiz)** dalam 3 tingkat kesulitan (*Mudah, Sedang, Sulit*), 5 soal unik per sesi, dan reaksi animasi maskot **Melo**.
- **Cara kerja sistemnya**:
  - Mengacak 5 chord tanpa pengulangan dari pool kesulitan di `EAR_POOLS` (hingga seluruh 37 chord di level Sulit) dan memilih 3 pengecoh acak tiap soal.
  - *Ear Training* memutar audio chord lewat Karplus-Strong; *Chord Shape Quiz* menggambar diagram SVG misteri tanpa nama lewat `drawChordDiagram(chord, shapeQuizSvg)`.

### 8. Chatbot AI Melo — Proxy Serverless Aman & Sistem Plan A/B/C (`api/chat.js`, `askGemini`)
- **Fungsi**: Asisten tutor gitar AI yang bisa dibuka lewat tombol *"Talk to Melo"* di header—mendukung memori percakapan multi-giliran, pencocokan bahasa ketat (ID/EN), format Markdown rapi, dan selalu mengarahkan ke fitur bawaan website.
- **Cara kerja sistemnya**:
  - **API Key 100% Tersembunyi di Server**: Saat live di Vercel, browser hanya mengirim `{ prompt, history }` ke endpoint **`POST /api/chat`** ([api/chat.js](api/chat.js)). Server Vercel membaca `process.env.GEMINI_API_KEY` dari *Environment Variables* lalu menghubungi Google Gemini—API key tidak pernah terlihat di browser maupun di GitHub.
  - **Arsitektur Failover 3 Lapis (Plan A → Plan B → Plan C)**:
    - **Plan A (Utama Cepat)**: Memanggil `gemini-3.5-flash-lite` (timeout 9 detik + 1× auto-retry 500ms jika `503 high demand`).
    - **Plan B1 & B2 (Cadangan Cloud)**: Otomatis berpindah ke `gemini-flash-latest` (timeout 12 detik), lalu jika masih sibuk menjalankan *auto-discovery* (`GET /v1beta/models`) untuk mencari model Gemini aktif lain dalam batas total waktu 26 detik (aman di bawah `maxDuration: 30` di [vercel.json](vercel.json)).
    - **Plan C (Offline Fallback Halus)**: Jika seluruh server cloud sedang down atau internet putus, frontend otomatis beralih ke mesin respon lokal bilingual (`getMockMeloResponse`) sehingga Melo tidak pernah error atau macet loading (dilengkapi kunci anti-dobel `isMeloSending` + `try/finally`).
  - **Memori Percakapan & Markdown Aman XSS**: Menyimpan hingga 12 giliran terakhir di `meloChatHistory` agar Melo ingat konteks obrolan dan tidak mengulang sapaan pembuka, serta merender heading, garis pemisah, bullet, dan blok chord monospace dengan aman di `parseMarkdown()`.

### 9. Mesin Terjemahan Dwibahasa & Banner Kutipan (`TRANSLATIONS`, `applyLanguage`, `initQuotesSlideshow`)
- **Cara kerjanya**: Mengubah seluruh elemen `[data-i18n]`, placeholder, opsi dropdown, dan kutipan antara Indonesia (`IN`) dan Inggris (`EN`) secara instan tanpa reload halaman, dengan preferensi tersimpan di `localStorage`. Banner bawah memutar 4 foto gitar Pixabay dengan transisi pudar setiap 4 detik dan gradasi gelap di sisi kiri.

---

## 📝 Ringkasan Perubahan Terbaru (21 – 25 Desember 2026)

### 1. Redesain UI Minimalis, Hangat & Dewasa (21 – 23 Des)
- Mengganti tampilan lama yang terlalu kartun (border tebal `3px`, shadow komik, font `Fredoka`) menjadi tampilan studio musik editorial yang hangat dan mudah dibaca—**dengan palet warna asli yang tetap sama** (terracotta, warm orange, peach, gold, sage, warm brown, cream, charcoal). *(Versi UI lama tetap disimpan aman di `backup_before_ui_redesign/`.)*
- Mengganti tipografi ke **`Fraunces`** + **`DM Sans`**, menambahkan lapisan *warm refinement* (latar krem hangat `#FFFAF3` dan kontras teks/label lebih tajam), ikon SVG garis tipis seragam, aksen terracotta (header/footer top bar, motif 6 garis senar gitar), dan animasi goyang halus tiap 2 detik pada tombol *Talk to Melo*.
- Mengganti foto hero utama ke `pixabay_5.jpg` dengan tinggi adaptif viewport (`clamp(350px, calc(100vh - 140px), 460px)`) dan gradasi *multi-stop* yang rata, menyamakan 4 foto banner quotes (`pixabay_1`–`pixabay_4.jpg`) dengan `background-size: cover`, serta memperbarui kredit footer (*"Stock images via Pixabay"* & *"Logo & Melo mascot by Queensya"*).

### 2. Konten Lokal & Lokalisasi (21 – 23 Des)
- Mengganti 3 lagu barat di Practice Songs dengan 3 lagu daerah Indonesia akurat (kunci C — `C, F, G`): **Gundul-Gundul Pacul**, **Ampar-Ampar Pisang**, dan **Rasa Sayange**.
- Melengkapi terjemahan dwibahasa (ID/EN) untuk seluruh opsi dropdown **Chord Progression Jam Looper** dan menghapus opsi placeholder yang tidak diperlukan.

### 3. Keamanan API Key, Kecepatan & Keandalan Melo AI (23 – 25 Des)
- Memindahkan pemanggilan Gemini API ke **Vercel Serverless Function** ([api/chat.js](api/chat.js)) + menambahkan [vercel.json](vercel.json) (`maxDuration: 30s`), merapikan `.gitignore`, membersihkan key lama yang sempat hardcoded, serta mempertahankan dukungan testing lokal lewat `config.env` di Live Server.
- Mengganti model ke **`gemini-3.5-flash-lite`** (cepat 1–3 detik) dengan failover ke **`gemini-flash-latest`**, *live auto-discovery*, dan `maxOutputTokens: 4096` (memperbaiki jawaban yang sempat terpotong di tengah kalimat).
- Memperkuat prompt Melo dengan **Rule #1 Pencocokan Bahasa Ketat** (pertanyaan Inggris wajib dibalas 100% Inggris), **Feature-Aware Routing** (selalu mengarahkan ke fitur bawaan website, bukan download aplikasi luar), dan **Rule #7 Percakapan Natural**.
- Menambahkan **Multi-Turn Conversation Memory** (`meloChatHistory`, 12 giliran terakhir) agar Melo nyambung saat ditanya lanjutan dan tidak mengulang sapaan *"Welcome to Little Notes Studio!"*.
- Meng-upgrade `parseMarkdown()` agar simbol `###`, `---`, dan bullet `* / -` tampil rapi tanpa simbol mentah.
- Memasang pengaman anti-mandek (`isMeloSending` lock, timeout frontend 28 detik, `try/finally` pembersihan indikator mengetik, dan Plan C offline yang diperkaya).

---

## 📁 Struktur Berkas

```text
├── index.html                 # Layout utama SPA, section, drawer, dan footer
├── style.css                  # Sistem desain hangat minimalis, animasi & responsif
├── app.js                     # Logika frontend (Audio engine, tuner, kuis, i18n, klien Melo)
├── api/
│   └── chat.js                # Vercel Serverless Function (proxy aman Gemini + failover Plan A/B)
├── vercel.json                # Konfigurasi timeout serverless (maxDuration: 30s)
├── .gitignore                 # Melindungi .env, .env.local, config.env, dan .vercel dari Git
├── config.env.example         # Contoh konfigurasi API key untuk testing lokal
├── assets/
│   ├── pictures/              # Foto hero & slideshow (stock images via Pixabay)
│   ├── mascot/                # Logo & maskot Melo karya Queensya
│   └── audio/                 # Aset audio statis (jika ada)
├── backup_original/           # Cadangan versi paling awal sebelum 3 fitur baru
├── backup_before_ui_redesign/ # Cadangan UI lama tepat sebelum redesain minimalis
├── README.md                  # Dokumentasi bahasa Inggris
└── README_ID.md               # Dokumentasi bahasa Indonesia (berkas ini)
```

---

## 🚀 Cara Menjalankan & Deploy ke Vercel

### Menjalankan Secara Lokal
- **Opsi 1 — Simulasi Vercel Penuh (Direkomendasikan, langsung mengetes `/api/chat`):**
  ```bash
  npm i -g vercel
  vercel login
  vercel link
  vercel env pull .env.local
  vercel dev
  ```
  Lalu buka `http://localhost:3000`.
- **Opsi 2 — VS Code Live Server (Cepat untuk edit UI):**
  Buat file lokal `config.env` (di-ignore Git) berisi `GEMINI_API_KEY=key_kamu`, lalu klik **Go Live** di VS Code.

### Deploy ke Vercel
1. Push repository ke GitHub (`config.env` dan `.env` otomatis diabaikan).
2. Import repo di **[vercel.com](https://vercel.com)** dengan **Framework Preset: Other**.
3. Masuk ke **Settings → Environment Variables**, tambahkan `GEMINI_API_KEY` berisi API key Google AI Studio kamu.
4. Klik **Deploy**—setiap `git push` berikutnya otomatis men-deploy versi terbaru.

---

## 🧡 Kredit
- **Desain, Kode, Logo & Maskot Melo**: Karya **Queensya** (Little Notes Studio).
- **Fotografi**: Stock images via **Pixabay**.
