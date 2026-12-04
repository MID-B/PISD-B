# Status dan prosedur migrasi database

Pemeriksaan read-only pada 4 Desember 2026 terhadap database default `neondb` pada proyek Neon `PISD x Andima Transportindo`: tabel `public.b2_register` ada; tabel `public._prisma_migrations` dan `public.schema_migrations` tidak ditemukan; kolom `neon_auth_user_id` dan `neon_demo_password_enabled` tidak ditemukan. Pemeriksaan branch default ini **belum membuktikan** bahwa URL terenkripsi di Vercel menunjuk ke branch yang sama. Tidak ada migrasi yang dijalankan.

| Artefak | Tujuan | Status |
| --- | --- | --- |
| `prisma/schema.prisma` | Generator client dan datasource PostgreSQL | Tidak ada model atau folder `prisma/migrations`; belum ada baseline Prisma Migrate. |
| `neon/20261204_link_register_to_neon_auth.sql` | Menambah kolom dan FK Neon Auth | Kolom tidak ditemukan di branch yang diperiksa; status branch lain belum diketahui. Hanya relevan untuk Neon Auth. |
| `neon/20261204_enable_demo_passwords.sql` | Menambah flag kata sandi demo | Kolom tidak ditemukan di branch yang diperiksa; status branch lain belum diketahui. Hanya relevan untuk demo Neon Auth. |
| `supabase/migrations/202610130001_activity_logging.sql` | Tabel, indeks dan kebijakan log aktivitas | Skrip manual; status penerapan di Supabase belum diverifikasi. |
| `supabase/manual/` dan `supabase/sql/` | Akses dan pemeliharaan operasional | Manual; status setiap target belum diverifikasi. |
| `neon/reports/20261203_pemeriksaan_sebelum_pindah.sql` | Membandingkan data sebelum pindah | Query pemeriksaan, bukan migrasi. |

## Menjalankan SQL manual pada lingkungan uji

1. Identifikasi project, branch, database dan pemilik data. Gunakan branch development atau clone yang sesuai, dengan backup dan rencana rollback.
2. Baca seluruh SQL dan prasyaratnya. Kedua skrip Neon tidak idempotent: eksekusi ulang setelah kolom ada akan gagal. Skrip FK memerlukan `neon_auth."user"` dan hanya relevan untuk Neon Auth, yang bukan auth utama.
3. Untuk Neon, gunakan koneksi **direct/unpooled** dengan hak yang sesuai; jangan membagikan atau memasukkan URL kredensial ke Git. Contoh PowerShell setelah mengisi variabel sesi secara aman:

   ```powershell
   psql $env:NEON_DIRECT_DATABASE_URL -v ON_ERROR_STOP=1 -f neon/20261204_link_register_to_neon_auth.sql
   psql $env:NEON_DIRECT_DATABASE_URL -v ON_ERROR_STOP=1 -f neon/20261204_enable_demo_passwords.sql
   ```

   Contoh ini untuk fitur Neon Auth pada branch uji yang memenuhi prasyarat, bukan langkah wajib untuk laporan MID. Pastikan target dan status sebelum menjalankan SQL pada production.
4. Untuk Supabase, baca header dan dampak setiap SQL; jalankan hanya skrip yang diperlukan melalui SQL Editor atau `psql` pada target yang benar. Beberapa skrip mengubah kebijakan atau akses akun dan bukan paket migrasi otomatis.
5. Verifikasi skema, constraint, kebijakan dan alur aplikasi. Catat nama file, checksum, target, waktu, pelaksana dan hasil dalam sistem migrasi tim; saat ini ledger migrasi repo belum lengkap.

Sebelum memakai Prisma Migrate pada database eksisting, buat baseline sesuai skema aktual dan uji di branch terisolasi. Jangan membuat baseline dengan menimpa database production.

## Pemeriksaan data sebelum cutover

Laporan SQL di `neon/reports/` dapat dijalankan read-only pada kedua database untuk membandingkan agregat dan sidik data jika skemanya kompatibel. Pada pemeriksaan 4 Desember, view issue Supabase berisi 65 HRMS; proyek Neon yang diperiksa berisi 60 HRMS dan 307 CCR. Angka tersebut tidak menjamin sinkronisasi atau kesetaraan isi. Pastikan URL Vercel, branch, freshness, otorisasi dan hasil laporan dengan akun yang benar sebelum menyatakan migrasi selesai.
