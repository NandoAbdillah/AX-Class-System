# LyfeeAX – A10 Class Booking System

## 1. Deskripsi Singkat Proyek

LyfeeAX merupakan website sistem pemesanan dan pengelolaan ruang kelas di Gedung A10 Teknik Informatika UNESA. Website ini dikembangkan untuk membantu mahasiswa dalam melihat informasi ruangan, memeriksa jadwal penggunaan, serta melakukan pemesanan ruangan secara lebih mudah.

Website dapat diakses melalui: https://lyfeeax.up.railway.app/

## 2. Fitur-Fitur Utama

- **Pemesanan Ruangan:** Melihat informasi ruangan dan melakukan pemesanan sesuai kebutuhan.
- **Informasi Jadwal dan Status Ruangan:** Menampilkan jadwal serta status penggunaan ruangan.
- **Peta Gedung 3D:** Menampilkan visualisasi gedung untuk membantu pengguna mengenali lokasi ruangan.
- **Fitur Aksesibilitas:** Menyediakan pengaturan tampilan dan bantuan aksesibilitas bagi pengguna.
- **Asisten AI Lyfee:** Membantu pengguna memperoleh informasi dan panduan penggunaan website.
- **Kustomisasi Avatar:** Memungkinkan pengguna menyesuaikan tampilan karakter/avatar.
- **Ulasan dan Laporan Fasilitas:** Memfasilitasi pengguna untuk memberikan ulasan atau melaporkan masalah fasilitas.
- **AX Feed dan Leaderboard:** Menyediakan ruang informasi komunitas serta tampilan peringkat pengguna.
- **Panel Pengelola:** Menyediakan fitur pengelolaan sesuai hak akses pengguna.

## 3. Cara Menjalankan Website (Setup)

### Persyaratan

Pastikan perangkat telah memiliki:
- Node.js dan npm.
- PostgreSQL.
- Git.

### Langkah-Langkah

1. Clone repository proyek:

   ```bash
   git clone https://github.com/NandoAbdillah/AX-Class-System.git
   ```

2. Masuk ke folder proyek:

   ```bash
   cd AX-Class-System
   ```

3. Instal seluruh dependency:

   ```bash
   npm install
   ```

4. Buat file `.env` pada folder utama proyek. Isi variabel lingkungan sesuai konfigurasi database dan layanan yang digunakan. Contoh nama variabel:

   ```env
   DATABASE_URL=
   GEMINI_API_KEYS=
   GEMINI_MODEL=
   GOOGLE_CLIENT_ID=
   GOOGLE_CLIENT_SECRET=
   ```

   Isi nilai setiap variabel menggunakan kredensial milik lingkungan pengembangan. Jangan mengunggah file `.env` yang berisi kredensial atau kata sandi ke repository publik.

5. Siapkan database PostgreSQL. Jalankan file SQL yang tersedia di folder `migrations/` sesuai urutan, yaitu `001_init.sql` kemudian `002_seed_rooms.sql`.

6. Jalankan server pengembangan:

   ```bash
   npm run dev
   ```

7. Buka alamat berikut pada browser:

   ```text
   http://localhost:5173
   ```

## 4. Screenshot Tampilan Website

### Beranda

![Tampilan Beranda](docs/screenshots/beranda.png)

<!-- Login: tambahkan docs/screenshots/login.png, lalu hapus tanda komentar ini.
### Login

![Tampilan Login](docs/screenshots/login.png)
-->

### Peta Gedung 3D

![Tampilan Peta Gedung 3D](docs/screenshots/peta-3d.png)

### Jadwal dan Pemesanan Ruangan

![Tampilan Jadwal dan Pemesanan](docs/screenshots/jadwal-penyewaan.png)

### Fitur Aksesibilitas

![Tampilan Fitur Aksesibilitas](docs/screenshots/aksesibilitas.png)

### Asisten AI Lyfee

![Tampilan Asisten AI](docs/screenshots/asisten-ai.png)

### Kustomisasi Avatar

![Tampilan Kustomisasi Karakter](docs/screenshots/kustomisasi-karakter.png)

### AX Feed

![Tampilan AX Feed](docs/screenshots/AXFeed.png)

### Panduan Pengguna Baru

![Tampilan Panduan Pengguna Baru](docs/screenshots/panduan-pengguna-baru.png)

### Profil Pengguna

![Tampilan Profil Pengguna](docs/screenshots/profil.png)

### Panel Pengelola

![Tampilan Panel Pengelola](docs/screenshots/panel-pengelola.png)
