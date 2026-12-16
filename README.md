a10-class-book-system/
├── .env                        # Variabel rahasia lokal (DATABASE_URL, dll - jangan di-commit)
├── package.json                # Daftar dependensi & script (npm run dev, build, dll)
├── svelte.config.js            # Konfigurasi utama SvelteKit (adapter, alias folder)
├── vite.config.js              # Konfigurasi bundler Vite & Tailwind CSS
│
├── migrations/                 # File SQL mentah untuk dijalankan di DBeaver
│   ├── 001_init.sql
│   └── 002_seed_rooms.sql
│
└── src/                        # SELURUH KODE APLIKASI ADA DI SINI
    ├── app.html                # Kerangka HTML utama (seperti _document.js / root html)
    ├── app.css                 # File CSS global & import Tailwind CSS
    ├── hooks.server.js         # Middleware server (penjagaan login/auth sebelum halaman dibuka)
    │
    ├── lib/                    # Folder bersama (bisa di-import dari mana saja lewat '$lib/...')
    │   ├── components/         # Komponen UI reusable (FloorMap.svelte, StatusBadge.svelte, dll)
    │   ├── server/             # Kode khusus backend (tidak akan bocor ke browser!)
    │   │   ├── db.js           # Koneksi PostgreSQL
    │   │   └── booking.js      # Logika query database
    │   └── utils/              # Fungsi bantuan umum (format tanggal, dll)
    │
    └── routes/                 # SISTEM HALAMAN & API (File-based Routing)
        ├── +layout.svelte      # Kerangka tampilan global (Navbar, Sidebar, Footer)
        ├── +layout.server.js   # Data global yang dikirim ke semua halaman (misal: data user login)
        ├── +page.svelte        # Halaman Utama (URL: /)
        ├── +page.server.js     # Ambil data dari PostgreSQL khusus untuk Halaman Utama
        │
        ├── booking/
        │   └── new/
        │       ├── +page.svelte      # Halaman Form Booking (URL: /booking/new)
        │       └── +page.server.js   # Proses submit form (Form Actions)
        │
        └── api/                # Endpoint REST API (jika butuh return JSON)
            └── rooms/
                └── status/
                    └── +server.js    # URL: /api/rooms/status (GET, POST, dll)
                    