# Andima MID dan SMKI

Aplikasi internal untuk dashboard MID, Sales Performance, Issue Board, serta pengelolaan SMKI. Next.js menjalankan tampilan dan API. Supabase digunakan untuk autentikasi dan sebagian data operasional; laporan MID dapat membaca PostgreSQL Neon melalui Prisma.

## Kebutuhan

- Node.js **24.14.1** dan npm **11.11.0** digunakan dalam pemeriksaan lokal; Vercel menggunakan Node.js 24.x.
- Akses proyek Supabase dan, jika laporan Neon diaktifkan, connection string Neon dengan hak yang sesuai.
- Git dan koneksi internet; PostgreSQL client `psql` hanya diperlukan untuk SQL manual.

## Instalasi dan pengembangan

```bash
git clone https://github.com/MID-B/PISD-B.git
cd PISD-B
npm ci
```

Perintah instalasi menjalankan `postinstall` untuk membuat Prisma Client di `lib/generated/prisma`; hasil generate tidak disimpan di Git. Buat `.env.local` di root dan isi nilai dari pengelola proyek:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Dibutuhkan ketika laporan MID menggunakan Neon
NEON_DATABASE_URL=
NEXT_PUBLIC_NEON_MID_READS=0

# Opsional: gabungkan riwayat aktivitas SMKI dari Supabase dan Neon
NEXT_PUBLIC_NEON_ACTIVITY_HYBRID=0

# Opsional untuk terjemahan teks dinamis
AZURE_TRANSLATOR_KEY=
AZURE_TRANSLATOR_REGION=
```

Kunci service role dan URL database hanya untuk server; jangan gunakan awalan `NEXT_PUBLIC_` atau menyimpannya di Git. Gunakan database development atau branch terisolasi. URL dan anon key Supabase diperlukan oleh client; service role diperlukan oleh beberapa endpoint server. Tanpa Azure, terjemahan teks dinamis dapat terbatas, sementara label statis tetap tersedia.

```bash
npm run dev
```

Buka http://localhost:3000 dan gunakan akun yang berwenang. Restart server setelah mengubah environment. Untuk membaca laporan MID dari Neon, isi `NEON_DATABASE_URL` dan set `NEXT_PUBLIC_NEON_MID_READS=1`; login dan validasi hak akses tetap memakai Supabase.

Untuk menggabungkan riwayat Log Activity SMKI dari Supabase dan Neon, isi `NEON_DATABASE_URL` dan set `NEXT_PUBLIC_NEON_ACTIVITY_HYBRID=1`. Akun yang ditampilkan mengikuti akses Supabase; catatan baru tetap disimpan sesuai konfigurasi yang sudah ada. Flag ini tidak menyinkronkan atau memindahkan data antar database.

## Build dan pengujian

```bash
npm run build
npm run start
npm run lint
node --test tests/unit/*.test.mjs
```

`build` membuat build production; `start` menjalankannya di port 3000. Test unit memakai mock dan tidak membuktikan koneksi database production. Pemeriksaan sebelumnya menghasilkan build dan 102 test lulus; lint masih melaporkan 24 error dan 44 warning. Jalankan kembali setelah perubahan.

## Database dan arsitektur

### Persiapan koneksi Aiven PostgreSQL

Jalur PostgreSQL standar tersedia untuk pengujian dengan `POSTGRES_ADAPTER=pg`.
Isi `NEON_DATABASE_URL` dengan URL PostgreSQL Aiven dan `POSTGRES_CA_CERT` dengan
sertifikat CA dari project Aiven, lengkap dengan baris BEGIN dan END. Sertifikat
dapat ditulis sebagai satu baris dengan `\n` di antara baris-barisnya. Kedua
variabel dibaca di server; jangan menambahkan awalan `NEXT_PUBLIC_`. Koneksi
memverifikasi sertifikat dan nama host. Konfigurasi ini tidak memindahkan data,
tidak mengubah sumber autentikasi Supabase, dan tidak otomatis mengalihkan seluruh
fitur aplikasi. Tabel, view, hak akses dan data Aiven harus diverifikasi sebelum
fitur pembacaan diaktifkan. Perubahan variabel environment memerlukan restart
server lokal atau deployment baru pada Vercel.

| Komponen | Penggunaan |
| --- | --- |
| Supabase Auth | Login, sesi, dan validasi akses utama. |
| Supabase PostgreSQL | Profil, pengelolaan akun, log dan alur lain yang belum dipindahkan. |
| Neon PostgreSQL | Sumber opsional untuk dashboard MID, issue, kebutuhan karyawan, tren dan outstanding. |
| Prisma 7 | Prisma Client dan adapter Neon untuk SQL pada server. Schema saat ini belum mendefinisikan model atau migrasi. |

Di Vercel production, `NEXT_PUBLIC_NEON_MID_READS=1` sudah disetel dan Supabase Auth tetap digunakan. Flag dimasukkan saat build; perubahan environment memerlukan build dan deployment baru. Koneksi dan data harus diverifikasi menggunakan akun yang berwenang. Flag aktivitas/login (`NEXT_PUBLIC_NEON_ACTIVITY_READS`, `NEXT_PUBLIC_NEON_ACTIVITY_EVENTS`, `NEXT_PUBLIC_NEON_LOGIN_HISTORY`) terpisah dan belum aktif bersama laporan MID. Neon Auth (`NEON_AUTH_PREVIEW`) adalah jalur percobaan.

## Migrasi database

Repo belum memiliki `prisma/migrations` atau baseline Prisma Migrate lengkap. `npx prisma generate` hanya menghasilkan client, bukan migrasi. Jangan menjalankan `prisma migrate deploy`, `db push`, atau SQL terhadap production dengan asumsi repo dapat merekonstruksi seluruh database.

## Pencarian dan Elasticsearch

Repository belum memiliki dependency, konfigurasi, indeks, atau endpoint Elasticsearch. Search/filter saat ini menggunakan logika aplikasi atau query Supabase/PostgreSQL. Jika Elasticsearch diperlukan, tim perlu menentukan data dan izin yang boleh diindeks, menyediakan cluster dan sinkronisasi, serta membuat endpoint server yang memvalidasi akses. Belum ada perintah Elasticsearch untuk project ini.

## Dependency utama

Versi terpasang berdasarkan `package-lock.json`; rentang yang diizinkan ada di `package.json`.

| Paket | Versi |
| --- | --- |
| Next.js / eslint-config-next | 16.3.5 |
| React / React DOM | 19.2.8 |
| Prisma / Prisma Client / adapter Neon | 7.8.0 |
| @neon/auth | 0.8.2 |
| @supabase/ssr / supabase-js | 0.12.7 / 2.117.3 |
| TypeScript / ESLint | 5.9.3 / 9.39.5 |
| Tailwind CSS / @tailwindcss/postcss | 4.3.3 |
| Recharts / Lucide React | 3.10.1 / 1.48.0 |
| @vladmandic/human | 3.3.6 |
| server-only / ua-parser-js | 0.0.1 / 1.0.41 |

`@vladmandic/human` digunakan untuk verifikasi wajah dalam alur lupa kata sandi. Tidak ditemukan integrasi SDK LLM pada source atau dependency langsung. Dependency lain dan type definitions tercantum di `package.json` dan lockfile.

## Struktur project

```text
app/                  Halaman dan API Next.js
components/           Komponen bersama
lib/                  Client, koneksi database, autentikasi dan helper
query/                Query dan pencatatan log
neon/                 SQL manual dan laporan pemeriksaan
prisma/schema.prisma  Konfigurasi Prisma Client
supabase/             SQL migrasi dan skrip manual Supabase
tests/unit/           Pengujian unit tanpa database production
```
