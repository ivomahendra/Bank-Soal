# Bank-Soal

Platform pembelajaran dan evaluasi untuk guru dan siswa SD, SMP, dan SMA. Frontend statis menggunakan GitHub Pages; database, Auth, dan Edge Functions menggunakan Supabase Free.

## Status pembangunan

- [x] Frontend baru responsif untuk Admin/Guru dan Siswa.
- [x] Login Admin melalui email + kata sandi.
- [x] Login siswa melalui ID siswa + kata sandi tanpa email pribadi.
- [x] Struktur jenjang SD kelas I–VI, SMP VII–IX, SMA X–XII.
- [x] Admin membuat akun siswa dan memberikan kata sandi awal.
- [x] Admin mengubah data siswa, status aktif/nonaktif/lulus, serta memindahkan siswa antarrombel.
- [x] Admin mengubah data siswa, status aktif/nonaktif/lulus, serta memindahkan siswa antarrombel.
- [x] Admin membuat rombongan belajar dan menempatkan siswa.
- [x] Admin menerbitkan materi belajar untuk jenjang dan mata pelajaran tertentu.
- [x] Bank soal PG, esai, dan jawaban singkat.
- [x] Paket soal dan penjadwalan tugas/kuis/ujian.
- [x] Siswa melihat tugas, mengerjakan soal, dan mengirim jawaban.
- [x] Autosave jawaban ujian di server dan pemulihan jawaban saat siswa melanjutkan sesi.
- [x] Penilaian otomatis PG/jawaban singkat dan penilaian esai oleh guru.
- [x] Guru memberi umpan balik esai; siswa melihat rincian nilai dan catatan setelah waktu rilis.
- [x] Guru memberi umpan balik esai; siswa melihat rincian nilai dan catatan setelah waktu rilis.
- [x] Pembatasan durasi ujian dan waktu rilis nilai.
- [x] RLS dan Edge Functions untuk operasi sensitif.
- [x] Workflow GitHub Actions untuk GitHub Pages disiapkan.
- [ ] Aktivasi akun Admin pertama.
- [ ] Aktifkan GitHub Pages menggunakan source **GitHub Actions** pada pengaturan repository.
- [ ] Uji end-to-end menggunakan akun Admin dan siswa nyata sebelum penggunaan sekolah.

## Login tanpa email untuk siswa

Supabase Auth memerlukan email atau nomor telepon untuk password sign-in standar. Website mengubah ID siswa menjadi alias internal deterministik, misalnya:

`SD00125` → `student.sd00125@students.banksoal.invalid`

Alamat `.invalid` ini bukan email pribadi, tidak digunakan untuk mengirim pesan, dan tidak perlu dimiliki siswa. Password tetap diverifikasi oleh Supabase Auth. Alias hanya dibuat/ditentukan aplikasi; ID siswa asli disimpan unik di `student_profiles`.

Akun siswa hanya dibuat Admin melalui Edge Function `school-api`. Pendaftaran mandiri siswa tidak tersedia.

## Arsitektur

- `index.html`, `assets/`: frontend statis.
- `config.js`: URL project dan publishable key. Publishable key memang boleh ada di browser; semua akses data tetap dibatasi RLS.
- `supabase/functions/school-api`: provisioning dan pembaruan akun siswa, perubahan status/perpindahan kelas, reset kata sandi, manajemen kelas, materi belajar, dan penjadwalan.
- `supabase/functions/school-exam`: dashboard siswa, materi sesuai jenjang, memulai/mengumpulkan ujian, autosave dan pemulihan jawaban, penilaian esai dan umpan balik, riwayat nilai terperinci setelah rilis, ganti kata sandi.
- `supabase/migrations/`: perubahan skema secara berurutan.
- `database/schema.sql`: baseline awal untuk database kosong; **jangan jalankan ulang** pada project yang sudah berjalan.

Edge Functions menggunakan secret key dari environment Supabase. Secret key tidak disimpan di GitHub atau frontend. Kunci jawaban hanya dibaca server-side; payload ujian siswa tidak menyertakan kunci.

## Setup Admin pertama (wajib sekali)

Tidak ada akun Admin default dan tidak ada pendaftaran publik. Buat akun Admin pertama melalui Supabase Dashboard:

1. Buka [Supabase Authentication Users](https://supabase.com/dashboard/project/xeqrwekxztwhxtfensla/auth/users).
2. Pilih **Add user**, masukkan email Admin dan kata sandi yang kuat, lalu buat user.
3. Buka **SQL Editor** dan jalankan SQL berikut, ganti email dan nama Admin dengan milik Anda:

```sql
insert into public.app_members(user_id, display_name, role)
select id, 'Nama Admin', 'owner'
from auth.users
where lower(email) = lower('admin@contoh.id')
on conflict (user_id) do update
set display_name = excluded.display_name, role = 'owner';
```

4. Masuk melalui website menggunakan email Admin dan kata sandi tadi.
5. Setelah masuk, buat kelas, lalu buat akun siswa. Siswa masuk memakai ID dan kata sandi awal yang ditetapkan guru.

Jangan menaruh password Admin, secret key, atau daftar kata sandi siswa di repository. Bagikan kredensial siswa secara pribadi dan minta siswa mengganti kata sandi awal.

## Deployment GitHub Pages

Workflow ada di `.github/workflows/pages.yml` dan berjalan pada push ke branch `rebuild/supabase-first-webapp`.

1. Buka **Settings → Pages** pada repository GitHub.
2. Pada **Build and deployment → Source**, pilih **GitHub Actions**.
3. Pastikan Actions diizinkan pada repository.
4. Push commit baru ke branch pembangunan ulang atau jalankan workflow manual.
5. URL project repository biasanya `https://ivomahendra.github.io/Bank-Soal/`.

GitHub Pages tidak menjalankan backend. Semua operasi sensitif dilakukan oleh Supabase Edge Functions.

## Migrations

Jalankan migration berurutan hanya pada database yang sesuai. Migration sudah diterapkan pada project Supabase `xeqrwekxztwhxtfensla`:

1. `20261219022842_school_scheduling_and_assessments.sql`
2. `20261219022915_protect_assessment_answer_keys.sql`
3. `20261219022956_admin_assessment_review_access.sql`
4. `20261219023318_consolidate_assessment_rls_policies.sql`
5. `20261219023530_learning_materials.sql`
6. `20261224010000_restrict_question_bank_reads.sql`

Jangan jalankan ulang baseline `database/schema.sql` atau migration yang sudah tercatat.

## Keamanan dan batasan

- Semua tabel pada schema public mengaktifkan RLS.
- Akses langsung ke bank soal, pilihan jawaban, dan kunci jawaban dibatasi untuk Admin/Guru melalui RLS; siswa menerima snapshot soal tanpa kunci melalui Edge Function.
- Jawaban ujian disimpan per pertanyaan melalui Edge Function setelah validasi kepemilikan percobaan, status, tenggat, durasi, dan identitas soal. Saat melanjutkan ujian, jawaban tersimpan dipulihkan; proses pengumpulan menggabungkan jawaban terbaru dengan salinan server.
- Penilaian diproses server-side.
- Role tidak diambil dari `user_metadata` yang dapat diedit pengguna.
- Edge Functions memvalidasi JWT dan peran Admin sebelum tindakan administrasi.
- Auth rate limiting berlaku pada endpoint login Supabase Auth.
- Nilai hanya dirilis sesuai jadwal; default rilis pada tenggat tugas.
- Paket Free memiliki batas kuota/kapasitas dan ketentuannya dapat berubah; pantau penggunaan secara berkala.
- Simpan cadangan database secara terpisah. Jangan menganggap paket Free menyediakan backup otomatis.

## Pengembangan lokal

Jalankan web server statis dari folder repository:

```bash
python -m http.server 8000
```

Buka `http://localhost:8000`.
