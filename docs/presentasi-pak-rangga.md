# Materi presentasi dan demo: Andima MID dan SMKI

## 1. Tujuan aplikasi

Andima menyediakan dashboard MID untuk ringkasan bisnis, Sales Performance dan Issue Board, serta area SMKI untuk aktivitas dan pengelolaan akun sesuai hak akses.

## 2. Alur pengguna

Pengguna login melalui Supabase Auth. MID menampilkan dashboard, tren penjualan, outstanding dan issue; SMKI menyediakan log aktivitas serta pengelolaan akun. Akses dan data yang terlihat bergantung pada akun dan kebijakan yang berlaku.

## 3. Arsitektur data

Next.js menangani tampilan dan endpoint. Supabase menyediakan autentikasi dan data untuk alur yang belum dipindahkan. Vercel dikonfigurasi agar laporan MID membaca Neon melalui Prisma; pengujian sesi pengguna dan kesesuaian branch masih perlu diselesaikan. Neon Auth tersedia sebagai percobaan dan bukan login utama.

## 4. Kesiapan teknis

Build production dan TypeScript berhasil; 102 unit test lulus. Lint belum bersih: pemeriksaan terakhir 24 error dan 44 warning. Elasticsearch belum terintegrasi; pencarian memakai kemampuan aplikasi/database yang sudah ada.

## 5. Status migrasi

Belum ada baseline Prisma Migrate lengkap. Skrip SQL dalam repo bersifat manual dan harus diperiksa terhadap branch tujuan. Dua kolom Neon Auth belum ada pada branch default yang diperiksa. Perbedaan data issue Neon dan Supabase perlu divalidasi sebelum menyimpulkan migrasi selesai.

## 6. Demo yang disarankan

1. Login dengan akun demo yang sah dan tunjukkan hak aksesnya.
2. Buka Dashboard MID, jelaskan ringkasan dan periksa apakah data termuat.
3. Buka Sales Performance, ubah rentang tanggal dan tunjukkan grafik serta outstanding.
4. Buka Issue Board, gunakan filter sumber, status dan tanggal; catat jumlah hasil.
5. Dengan akun berwenang, buka SMKI dan tunjukkan log aktivitas tanpa mengubah atau menghapus data.
6. Tunjukkan README untuk instalasi, build, konfigurasi database, status migrasi dan keterbatasan Elasticsearch.

Sebelum demo, pastikan akses akun, jaringan, status Vercel, sumber database dan data yang akan ditampilkan. Siapkan contoh tampilan cadangan jika layanan eksternal tidak tersedia. Jangan menampilkan kredensial atau data pribadi yang tidak diperlukan.

## 7. Hal yang perlu dituntaskan

- Verifikasi laporan Neon melalui sesi production dan selaraskan perbedaan data dengan pemilik data.
- Tentukan baseline, ledger dan rencana migrasi untuk setiap database/branch.
- Perbaiki lint dan sepakati apakah Elasticsearch diperlukan beserta sumber data dan hak aksesnya.
- Tentukan cakupan dan jadwal migrasi log dan proses akun yang masih berada di Supabase.
