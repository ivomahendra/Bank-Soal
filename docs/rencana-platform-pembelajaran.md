# Rencana Platform Pembelajaran dan Evaluasi Bank-Soal

Status: rancangan yang disepakati, belum diterapkan ke database produksi.

## Keputusan produk

- Hosting frontend: GitHub Pages (statis).
- Database dan autentikasi: Supabase Free, tanpa layanan berbayar.
- Peran utama: Admin (guru) dan Siswa.
- Akun siswa hanya dibuat oleh Admin; tidak ada pendaftaran mandiri siswa.
- Siswa masuk memakai ID siswa + kata sandi, tanpa email pribadi.
- Jenjang: SD kelas 1–6, SMP kelas 7–9, SMA kelas 10–12.
- Alur utama: guru menyusun materi dan soal, menjadwalkan tugas/kuis/ujian, siswa mengerjakan, sistem mengevaluasi, guru dan siswa melihat hasil sesuai hak akses.

## Arsitektur login ID siswa

Supabase Auth tetap menjadi penerbit sesi dan token. Karena Supabase Auth password sign-in menggunakan identitas Auth (misalnya email/telepon), ID siswa dipetakan di sisi server ke identitas internal yang tidak ditampilkan kepada siswa.

- Frontend GitHub Pages hanya memegang Supabase publishable key.
- Siswa login langsung ke Supabase Auth menggunakan alias internal hasil pemetaan ID, sehingga rate limit Auth tetap berasal dari browser pengguna. Edge Function menangani pembuatan akun siswa oleh Admin, reset kata sandi oleh Admin, dan perubahan kata sandi siswa.
- Edge Function menggunakan secret key hanya melalui environment secret server-side.
- ID siswa dipetakan secara deterministik di frontend ke alias internal `student.<id>@students.banksoal.invalid`. Alias bukan alamat email pribadi dan tidak digunakan untuk mengirim email; Supabase Auth tetap memverifikasi kata sandi. ID siswa disimpan unik di `student_profiles`.
- Endpoint login memberi pesan gagal yang generik, menerapkan validasi input dan pembatasan percobaan untuk mengurangi enumerasi ID siswa.
- Fungsi administrasi wajib memvalidasi JWT pemanggil dan memeriksa peran Admin dari data otorisasi yang tidak dapat diedit oleh pengguna.
- Jangan pernah mempercayai role/jenjang/kelas dari user_metadata yang dapat diedit pengguna.
- Akun Admin dibuat melalui proses bootstrap pemilik yang terkendali; tidak ada endpoint publik untuk menaikkan peran menjadi Admin.

## Struktur data yang direncanakan

### Identitas, kelas, dan siswa
- `app_members`: identitas anggota dengan peran Admin atau Siswa (dengan dukungan pemilik awal bila dibutuhkan).
- `student_profiles`: ID siswa unik, nama, status akun, jenjang/kelas melalui penempatan kelas.
- `class_groups`: rombongan belajar, tingkat kelas, nama rombel, dan tahun ajaran.
- `class_memberships`: riwayat penempatan siswa ke kelas.
- Tidak ada tabel alias yang perlu dibaca publik; ID unik diperiksa server saat akun dibuat.

### Penugasan dan jadwal
- `assignments`: tugas/kuis/ujian yang merujuk ke paket soal.
- `assignment_targets`: sasaran kelas atau siswa, agar satu jadwal dapat diberikan ke beberapa kelas tanpa menyalin paket.
- Jadwal menyimpan waktu publikasi, mulai, tenggat, durasi, jumlah percobaan, kebijakan keterlambatan, dan waktu rilis hasil.
- Status diturunkan secara konsisten: draft, terjadwal, akan datang, aktif, ditutup, dan diarsipkan.
- Simpan waktu sebagai timestamptz; tampilkan mengikuti zona waktu pengguna/sekolah (default Asia/Jakarta).

### Pengerjaan dan evaluasi
- `assessment_attempts`: percobaan siswa, waktu mulai/kirim, status, skor, dan nomor percobaan.
- `attempt_answers`: jawaban per soal, poin, status penilaian, dan catatan penilai.
- Pilihan ganda dan jawaban singkat yang memiliki kunci dapat dinilai otomatis sesuai aturan soal.
- Esai dinilai guru memakai rubrik; nilai akhir dihitung setelah semua komponen yang wajib dinilai selesai.
- Simpan snapshot pertanyaan/pilihan saat percobaan dimulai agar perubahan bank soal tidak mengubah ujian yang sedang/ telah dikerjakan.
- Hasil dan pembahasan baru ditampilkan mengikuti kebijakan rilis yang ditentukan guru.

## Keamanan jawaban dan akses siswa

Skema awal saat ini menyimpan `questions.answer_key`, `questions.explanation`, dan `question_options.is_correct` pada tabel yang sama dengan konten soal. Pola ini tidak boleh langsung dibuka ke peran Siswa.

Sebelum fitur siswa dirilis:
- Pisahkan kunci jawaban/rubrik internal ke tabel privat atau akses server-side yang tidak dapat dibaca Siswa.
- Siswa tidak mendapat akses langsung ke tabel bank soal dan tabel pilihan yang berisi penanda jawaban benar.
- Edge Function menyajikan payload soal yang sudah disaring dan menerima jawaban.
- Penilaian otomatis dilakukan di server, bukan dengan mengirim kunci jawaban ke browser.
- RLS membatasi siswa ke profil, kelas, penugasan, percobaan, dan hasil miliknya sendiri.
- Guru hanya mengelola siswa/kelas dan penugasan dalam ruang lingkup yang diberikan.
- Uji kebocoran kunci jawaban, IDOR, perubahan role, perubahan kelas, akses lintas kelas, dan pengiriman jawaban di luar jadwal.

## Pengalaman pengguna

### Admin/Guru
1. Dashboard aktivitas dan jadwal.
2. Manajemen siswa dan kelas; buat akun, unduh/cetak daftar ID, reset kata sandi.
3. Bank soal dan materi.
4. Penyusunan paket ujian.
5. Penjadwalan tugas, kuis, dan ujian ke kelas/siswa.
6. Pemantauan pengerjaan, penilaian esai, rekap nilai, dan analisis per indikator/soal.

### Siswa
1. Login ID siswa dan kata sandi.
2. Dashboard tugas akan datang, aktif, dan selesai.
3. Petunjuk, timer, navigasi soal, penyimpanan jawaban, dan konfirmasi pengumpulan.
4. Riwayat nilai dan pembahasan setelah guru mengizinkan.

## Tahapan implementasi

1. Migrasi skema identitas, peran, kelas, dan profil siswa.
2. Edge Functions untuk provisioning akun, login ID siswa, reset dan ubah kata sandi.
3. RLS dan pemisahan kunci jawaban; audit keamanan sebelum membuka akses siswa.
4. Modul Admin untuk siswa, kelas, dan akun.
5. Modul penugasan dan penjadwalan.
6. Modul pengerjaan siswa dan penyimpanan percobaan.
7. Penilaian otomatis/manual dan laporan evaluasi.
8. Uji end-to-end dan deployment GitHub Pages.

## Batasan biaya dan operasional

Targetnya tetap pada paket gratis. Kuota, batas pemakaian, dan ketentuan layanan Supabase Free dapat berubah; rancangan tidak menganggap kuota gratis dijamin selamanya. Pantau penggunaan database, Edge Functions, Auth, dan bandwidth. Buat ekspor cadangan berkala di luar Supabase. Jangan menyimpan secret, kata sandi mentah, atau kredensial layanan di GitHub.
