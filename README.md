# Bank-Soal

Aplikasi web untuk menyusun dan mengelola bank soal pendidikan. Frontend statis dapat di-host tanpa server berbayar; PostgreSQL dan autentikasi menggunakan Supabase Free.

## Status

- [x] Proyek Supabase Free dibuat (region Singapore).
- [x] Skema awal 13 tabel dengan RLS pada seluruh tabel.
- [x] Referensi awal: 12 tingkat kelas SD–SMA, 11 mata pelajaran, Kurikulum Merdeka.
- [x] UI responsif baru: dashboard, bank soal, paket/kisi-kisi, materi/indikator, impor/cadangan.
- [x] CRUD soal PG/esai/jawaban singkat, filter, ekspor JSON, impor JSON.
- [x] Snapshot skema database tersimpan di `database/schema.sql`.
- [ ] Aktivasi akun pemilik pertama.
- [ ] Uji browser end-to-end dan audit akses setelah aktivasi.
- [ ] Publikasi hosting statis.

## Fitur

- Login dan pendaftaran akun.
- Bank soal pilihan ganda, esai, dan jawaban singkat.
- Metadata kelas, mapel, kurikulum, materi, tingkat kesulitan, dan taksonomi Bloom.
- Paket ujian dengan target jumlah, distribusi kesulitan, dan target Bloom.
- Materi dan indikator kompetensi.
- Impor dan ekspor JSON untuk cadangan/pemindahan data.
- Tidak membutuhkan API AI berbayar.

## Supabase

Project URL: `https://xeqrwekxztwhxtfensla.supabase.co`

Browser menggunakan publishable key. Kunci ini memang dirancang untuk frontend dan dibatasi oleh RLS. Jangan pernah menaruh secret key atau service-role key di frontend/repository.

Akses data diberikan hanya kepada akun yang tercatat pada `public.app_members`. Akun baru belum otomatis mendapat akses. Setelah mendaftar, pemilik harus menambahkan akun ke `app_members` dengan role `owner`, `editor`, atau `viewer` melalui pengelolaan database. Keanggotaan tidak dapat diubah melalui frontend.

## Menjalankan lokal

Karena menggunakan JavaScript modules, jalankan melalui web server lokal:

```bash
python -m http.server 8000
```

Buka `http://localhost:8000`.

## Cadangan

Supabase Free tidak menyediakan backup database otomatis. Gunakan menu **Impor & cadangan** untuk mengekspor koleksi soal secara berkala dan simpan file di luar Supabase/GitHub.

## Skema database

Snapshot DDL awal dan kebijakan akses tersedia di [`database/schema.sql`](database/schema.sql). File ini adalah baseline untuk proyek baru; jangan jalankan ulang pada database yang sudah berisi tabel.

## Tabel

`app_members`, `curricula`, `grade_levels`, `subjects`, `topics`, `competency_indicators`, `question_sets`, `questions`, `question_options`, `question_set_items`, `question_blueprint_items`, `question_tags`, `question_tag_links`.

## Keamanan

- Semua tabel pada schema `public` mengaktifkan RLS.
- Role `anon` tidak mendapat akses ke tabel aplikasi.
- Hanya anggota workspace dapat membaca data.
- `viewer` hanya membaca; `editor` dan `owner` dapat mengelola konten.
- Pengelolaan keanggotaan dilakukan melalui database, bukan frontend.
- File lama Google Apps Script/Groq dihapus dari cabang pembangunan ulang; riwayat dan berkas pada `main` tetap utuh.
