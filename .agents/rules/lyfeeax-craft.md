---
trigger: always_on
---

# LyfeeAX Craft & Anti-Slop Rules

1. **Kanvas 3D Full-Bleed & Non-Clipping:** Komponen diorama hero (`FloorDiorama3D` dengan `heroMode`) harus merender WebGL penuh (`alpha: true`, latar transparan) menggunakan `camera.setViewOffset` pada desktop (`>= 1140px`) dan mematikan kontrol sudut/pin masif saat hero aktif. Saat pengguna fokus ke figur/kanvas 3D (`pointerdown` / `WASD`) atau scroll ke bawah, blok judul hero harus fade-out mulus (`opacity` + `inert`) dan menyediakan tombol pulih `>= 44px`.
2. **Presisi Vektor & Kompas Orbital:** Jangan menumpuk ikon di atas garis/titik SVG kompas lantai (`01..EKSTERIOR`); beri kolom terpisah antara ikon, titik pada kurva (`pathLength="100"`), dan label. Bingkai sudut miring (seperti badge fakultas) wajib memakai SVG `<polygon vector-effect="non-scaling-stroke">` atau border utuh, bukan CSS `clip-path` + `box-shadow inset`.
3. **Zero-Overflow Mobile & Jarak Bebas FAB (`375px`):** Setiap anak CSS Grid pembungkus tabel/konten lebar wajib memiliki `min-width: 0; max-width: 100%;`. Pada viewport mobile (`<= 680px`), seluruh tombol interaktif wajib `>= 44px`, overlay pin 3D diklamp ke tepi kanvas, dan kontrol peta/footer/auth card diberi ruang bawah cukup agar tidak bertabrakan dengan tombol panggil AI mengambang.
4. **Live AI Suara Instan Tanpa Latensi:** Jaga sapaan asisten (`Lyfee`/`Axa`) tetap ter-prefetch di cache memori klien (`/api/tts`), putar `AudioBuffer` langsung tanpa encoding WAV ulang kecuali diminta listener, dan batasi jawaban lisan `/api/assistant` maksimal 2 kalimat ringkas tanpa markdown maupun em-dash (`\u2014`).
