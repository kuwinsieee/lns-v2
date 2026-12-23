BACKUP UI LAMA — LITTLE NOTES STUDIO
====================================

Folder ini menyimpan file tampilan (UI) Little Notes Studio TEPAT SEBELUM
diubah menjadi desain minimalis dewasa (masih memakai font Fredoka + Outfit,
border tebal 3px, shadow playful, emoji UI, dan 3 fitur baru: Chord Shape Quiz,
Strumming Pattern Visualizer, serta Chord Progression Jam Looper).

Isi folder:
- index.html : Markup lengkap sebelum redesain UI (1.008 baris)
- style.css  : Stylesheet lengkap sebelum redesain UI (3.456 baris)

Cara mengembalikan ke UI lama:
1. Salin (copy) `index.html` dan `style.css` dari folder ini ke folder utama
   (timpa file yang sekarang).
2. Jika ingin mengembalikan font SVG diagram chord di `app.js` juga, ubah
   kembali `"DM Sans, sans-serif"` di fungsi `drawChordDiagram()` menjadi
   `"Fredoka"` (untuk label fret/X/O) dan `"Outfit"` (untuk angka jari).
3. Lakukan hard refresh di browser (Ctrl + Shift + R).

Catatan tambahan:
- Folder `backup_original/` yang sudah ada sebelumnya menyimpan versi PALING
  AWAL proyek (sebelum 3 fitur baru Looper/Strumming/Shape Quiz ditambahkan).
