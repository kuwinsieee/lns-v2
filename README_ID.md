# 🎸 Little Notes Studio (Bahasa Indonesia)

Selamat datang di **Little Notes Studio**, ruang belajar gitar digital interaktif modern yang dirancang untuk membuat proses belajar gitar menjadi mudah, menarik, dan penuh kegembiraan! Aplikasi web ini dibangun sepenuhnya menggunakan teknologi frontend vanilla, menampilkan sintesis audio gitar yang realistis, deteksi nada berbasis mikrofon secara langsung, penggambaran diagram chord berbasis vektor (SVG), serta dukungan lokalisasi dwibahasa penuh.

---

## 📖 Latar Belakang & Tujuan Proyek

### Latar Belakang
Belajar bermain gitar adalah perjalanan seni yang indah, namun pemula seringkali dihadapkan pada kurva pembelajaran yang cukup terjal. Menggunakan tuner fisik yang terpisah, membaca diagram chord statis yang membosankan di buku, menyelaraskan tempo lagu secara manual, hingga berlatih dengan metronom "bip" yang monoton seringkali membuat latihan awal terasa kering, rumit, dan membosankan.

**Little Notes Studio** diciptakan untuk menjawab keresahan tersebut. Dengan menyatukan seluruh alat bantu penting belajar gitar ke dalam satu studio digital yang interaktif dan kaya visual, aplikasi ini mengubah latihan teknis yang kaku menjadi pengalaman bermain yang seru dan menyenangkan. Ini adalah asisten belajar yang menyederhanakan teori musik serta membimbing jari dan telinga Anda secara real-time.

### Tujuan & Sasaran
- **Aksesibilitas Tanpa Batas**: Menyediakan serangkaian alat bantu gitar berkualitas tinggi secara gratis dan langsung dapat dijalankan di browser apa pun tanpa perlu menginstal aplikasi.
- **Penguatan Interaktif**: Menggunakan overlay visual dinamis (diagram SVG dan fretboard interaktif) yang dipadukan dengan sintesis suara gitar asli untuk membangun hubungan intuitif antara mata, jari, dan pendengaran.
- **Metode Belajar yang Menyenangkan**: Memotivasi pengguna untuk terus berlatih melalui fitur kuis interaktif (Ear Training) dan feedback ekspresi menggemaskan dari maskot kami, Melo.
- **Utilitas yang Akurat**: Menyajikan alat bantu latihan yang presisi—seperti tuner mikrofon yang peka dan metronom visual—untuk mendukung sesi latihan gitar fisik di dunia nyata secara optimal.

---

## 🌟 Fitur Utama

### 1. 🎯 Fretboard Virtual Interaktif
- **Petikan Interaktif**: Klik pada area fretboard untuk membunyikan nada senar gitar yang sesuai secara instan.
- **Visualisasi Tangga Nada (Scale)**: Sorot pola nada tertentu pada leher gitar untuk mempermudah pemahaman posisi berbagai scale musik.
- **Overlay Posisi Chord**: Pilih chord standar untuk menampilkan letak penempatan jari yang presisi di atas fret.
- **Desain Proporsional**: Jarak antar kawat fret dihitung menggunakan rasio logaritmis untuk menyerupai dimensi leher gitar asli.

### 2. 📖 Kamus Chord Dinamis
- **Pustaka Lengkap**: Pelajari ratusan chord gitar mulai dari bentuk dasar (open chords) hingga chord lanjutan (seperti dominant seventh).
- **Render SVG Dinamis**: Diagram chord digambar secara real-time sebagai grafis vektor (SVG) dengan penunjuk label nomor jari yang jelas.
- **Pilihan Putar Suara**: Dengarkan chord dimainkan dalam bentuk genjrengan (*strumming*), petikan satu per satu (*arpeggiating*), atau dawai mandiri.
- **Tips Dwibahasa**: Setiap chord dilengkapi dengan nuansa musik serta tips latihan praktis dalam bahasa Inggris dan Indonesia.


### 3. 🔁 Chord Progression Jam Looper
- **Progresi Populer**: Latihan mengiringi progresi chord lagu terkenal (seperti *Pop 4-Chord*, *Stand By Me / Ballad*, *Emotional Pop*, *Campfire Rock*).
- **Loop Suara Sinkron**: Menghasilkan putaran audio pengiring yang mulus menggunakan sintesis dawai Web Audio Karplus-Strong.
- **Visual Bar Timeline**: Menyorot kartu chord yang sedang aktif beserta ketukan titik beat secara real-time.
- **Sinkronisasi Fretboard**: Otomatis memperbarui letak jari di fretboard virtual saat kunci berganti.

### 4. 🪕 Panduan Pola Genjrengan (Strumming Pattern)
- **Pelatih Irama**: Panduan visual untuk pola genjrengan penting (*Island Strum, Pop/Folk Basic, Ballad, 3/4 Waltz*).
- **Animasi Panah Real-Time**: Indikator arah panah (`↓`, `↑`, `—`) memantul dan menyala selaras dengan ketukan metronom.
- **Tips Kontekstual**: Rekomendasi lagu-lagu populer yang cocok dimainkan dengan masing-masing pola genjrengan.

### 3. 🎙️ Penyetem Gitar (Tuner)
- **Tuner Mikrofon Real-time**: Setem gitar Anda secara akurat menggunakan mikrofon perangkat.
  - *Sensitivitas Tinggi*: Didukung oleh algoritma domain waktu **Autocorrelation Pitch Detection** yang cepat.
  - *Sinyal Suara Mentah*: Menonaktifkan filter kompresi suara browser (seperti peredam bising dan gema) agar senar bernada rendah (terutama senar 6 / E2) tidak teredam browser.
  - *Penyaring Bising*: Dilengkapi Web Audio `BiquadFilterNode` low-pass filter (batas frekuensi 400Hz) untuk menyaring desah angin ruangan agar jarum tuner tidak melompat-lompat liar.
- **Tuner Referensi Manual**: Klik tombol peg senar untuk mendengar nada acuan gitar. Memutar petikan senar realistis secara berulang setiap 2.2 detik (meniru gitaris yang sedang menyetem secara manual).

### 4. 🎵 Sistem Lagu Latihan
- **Lirik & Chord Bergulir Otomatis**: Berlatihlah memainkan lagu-lagu populer dengan tampilan chord yang berjalan otomatis mengikuti tempo lagu.
- **Pengatur Kecepatan (Tempo)**: Perlambat atau percepat jalannya lagu untuk menyesuaikan tingkat kenyamanan latihan Anda.
- **Metronom Terintegrasi**: Aktifkan suara ketukan tempo pembantu untuk menjaga ritme permainan Anda agar tetap stabil.
- **Bantuan Visual Chord**: Lihat diagram bentuk chord yang dipakai di lagu tersebut secara instan di panel samping.

### 5. ⏱️ Metronom Animasi
- **Indikator Beat Visual**: Desain metronom grafis dengan ayunan jarum penunjuk ketukan tempo yang responsif.
- **Pilihan Ketukan**: Mendukung ketukan birama 2/4, 3/4, 4/4, dan 6/8.
- **Tap Tempo**: Ketuk tombol secara berulang untuk menghitung dan mengatur BPM secara instan.
- **Efek Suara Aksen**: Menggunakan suara ketukan kayu sintetis untuk membedakan ketukan kuat (aksen) dan ketukan lemah.

### 6. 👂 Kuis Ear Training (Uji Pendengaran)
- **Tebak Suara Chord**: Uji kepekaan pendengaran Anda dengan mendengarkan suara chord gitar yang dimainkan dan menebak namanya dengan benar.
- **Tingkat Kesulitan**:
  - *Mudah*: Menggunakan pool 5 chord dasar (C, G, E, Am, Em).
  - *Sedang*: Menggunakan pool 8 chord intermediate (ditambah D, F, Dm).
  - *Sulit*: Menggunakan seluruh 11 kunci database gitar.
- **Pengacakan Pintar**: Sistem otomatis mengacak 5 soal chord yang unik (tanpa ada chord yang terulang) di setiap permainan baru.
- **Mascot Speech Bubble**: Didukung oleh maskot **Melo** yang memberikan animasi ekspresi ceria (Clapping saat benar, Thinking saat berpikir/salah) dengan balon dialog penyemangat.

### 7. 🤖 Chatbot AI Melo
- **Asisten Terintegrasi**: Hubungi asisten belajar gitarmu melalui ikon chat Melo di pojok kanan atas.
- **Ditenagai Gemini API**: Tanyakan teori musik, tips gitar, atau pertanyaan lainnya dan dapatkan respons ramah secara instan.

### 8. 🖼️ Banner Slideshow Motivasi
- **Tata Letak Terpisah (Split Layout)**: Banner estetik di bagian bawah dashboard utama.
- **Pergantian Foto Halus**: Menampilkan 4 foto bertema gitar di sisi kanan secara bergantian dengan efek pudar (*cross-fade*) selama 4 detik.
- **Gradasi Warna Artistik**: Menggunakan linear gradient di sisi kiri agar teks kutipan putih kontras dan mudah dibaca di atas foto.
- **Kutipan Inspiratif**: Teks kutipan motivasi musik berbahasa ganda yang berubah secara otomatis dan disinkronkan dengan bahasa terpilih.

---

## 🛠️ Stack Teknologi & Implementasi

- **Tampilan & Layout**: Struktur HTML5 semantik dan responsif.
- **Sistem Desain (CSS)**: Vanilla CSS3 dengan custom properties (variabel), tata letak Grid/Flexbox, panel glassmorphism, animasi keyframe, dan scrollbar kustom.
- **Logika Program**: ES6+ JavaScript.
- **Web Audio API**:
  - *Sintesis Dawai Karplus-Strong*: Mensintesis suara dawai gitar akustik secara dinamis dengan mengisi buffer audio menggunakan noise putih lalu menyaringnya menggunakan filter delay low-pass rata-rata. Dipakai di fretboard, kuis, manual tuner, dan dictionary.
  - *Oscillator Ref*: Penghasil ketukan metronom.
- **i18n Translation Engine**: Mengubah seluruh bahasa teks (Menu, Judul, Keterangan, Placeholder, hingga Tombol) dari Inggris (EN) ke Indonesia (ID) secara instan tanpa perlu reload halaman.

---

## 📁 Struktur Berkas

```text
├── index.html            # Layout utama SPA, view, dan modal
├── style.css             # Unified stylesheet (token desain, animasi, responsif)
├── app.js                # Logika utama (Audio engine, kuis, tuner, translate)
├── assets/
│   ├── pictures/         # Foto slideshow (background_1.jpg sampai background_4.jpg)
│   ├── mascot/           # Maskot Melo (MELO-BOUNCING, MELO-THINKING, MELO-CLAPPING)
│   └── audio/            # Aset audio statis (jika ada)
├── .env                  # Variabel konfigurasi
├── README.md             # Dokumentasi bahasa Inggris
└── README_ID.md          # Dokumentasi bahasa Indonesia (berkas ini)
```

---

## 🚀 Cara Menjalankan Secara Lokal

Karena proyek ini murni dibangun sebagai aplikasi frontend statis, Anda tidak memerlukan langkah kompilasi khusus.

### Metode 1: Jalankan Langsung
Klik dua kali berkas `index.html` atau seret (*drag and drop*) berkas tersebut ke peramban (browser) web Anda.

### Metode 2: Server Statis Lokal (Sangat Direkomendasikan)
Agar izin akses mikrofon peramban (`getUserMedia`) berjalan dengan aman tanpa terhambat kebijakan keamanan lokal browser, jalankan server HTTP lokal:

**Menggunakan Python:**
```bash
python -m http.server 8000
```
Lalu buka browser Anda dan buka `http://localhost:8000`.

**Menggunakan Node.js (http-server):**
```bash
npx http-server -p 8000
```
Lalu buka browser Anda dan buka `http://localhost:8000`.

---

## 🐛 Masalah & Batasan yang Diketahui (Known Issues)

- **Akurasi Penempatan Chord & Lirik di Chatbot AI**:
  - *Masalah*: Ketika meminta chord dan lirik lagu tertentu dari **Chatbot AI Melo**, simbol chord dalam kurung siku (seperti `[C]`, `[G]`) terkadang bergeser sedikit dari suku kata lirik yang tepat, atau terdapat sedikit variasi spasi/penulisan lirik.
  - *Penyebab*: Hal ini disebabkan oleh batasan alami pembuatan teks pada API LLM (Gemini API) yang menghasilkan karakter secara sekuensial dan terkadang kesulitan memformat spasi presisi untuk penyelarasan vertikal antara chord dan suku kata lirik.
  - *Solusi Sementara*: Pengguna dapat melakukan kroscek dengan database chord statis atau menggunakan lagu-lagu terstruktur di dalam menu **Practice Songs** untuk panduan bermain yang 100% akurat.

---

## 🧡 Kenalkan Melo, Maskotmu!
**Melo** adalah maskot not balok lucu yang mendampingimu selama belajar:
- **Ikon Chatbot**: Tampil sebagai Melo yang memantul ceria (`MELO-BOUNCING.png`) siap menjawab pertanyaanmu.
- **Teman Kuis**: Berpikir bersamamu (`MELO-THINKING.png`) dan bertepuk tangan merayakan skormu (`MELO-CLAPPING.png`) dengan balon ucapan *"Aku bangga padamu!"*.
