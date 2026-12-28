# Penggunaan

Buat dan bagikan kanvas gambar kolaboratif di Cognis.

## Prasyarat

Administrator harus mengatur server Whiteboard dan kunci API. Cognis dan peramban harus dapat menjangkaunya. Penyuntingan memerlukan akses tulis ke papan yang dipilih.

## Contoh

**Mengonfigurasi layanan**

1. Buka pengaturan Nextcloud Whiteboard di Administration. Masukkan URL server Whiteboard dan kunci API server yang sesuai, sedikitnya 16 karakter.
2. Tetapkan batas unggahan gambar dalam byte. Nilai bawaan 1 048 576 byte; `0` menonaktifkan unggahan gambar tempel. Simpan dan jalankan uji aktivasi sebelum mengaktifkan modul. Cognis dan setiap peramban harus dapat mengakses server; proksi balik harus meneruskan peningkatan websocket.

**Membuat, menyunting, dan berbagi**

1. Buka `/whiteboards`, lalu pilih Papan Baru atau papan tersimpan. Tunggu kanvas terhubung sebelum menyunting. Jika ada beberapa papan tersimpan, ketik sebagian judul untuk menyaring daftar. Kosongkan kolom untuk melihat semua papan lagi. Pemilik dapat mengeklik dua kali judul papan, mengubah namanya, lalu menekan Enter.
2. Pilih alat gambar, bentuk, teks, atau seleksi. Gunakan urungkan/ulangi untuk memperbaiki perubahan. Menyeret dengan tombol tengah hanya menggeser tampilan Anda, bukan gambar bersama. Di kotak teks, tekan Enter untuk baris baru dan Ctrl+Enter untuk menyimpan. Ukuran kotak teks mengikuti jumlah baris. Seret pegangan samping untuk membungkus teks dan menambah tinggi kotak. Pemformatan berlaku untuk seluruh kotak atau bagian teks yang dipilih. Klik di luar kotak untuk menyimpan. Warna teks tetap sama saat diedit. Pemilih warna menampilkan warna objek yang dipilih. Setelah berpindah objek, batalkan pilihan untuk mengembalikan warna gambar semula. Pipet warna menerapkan warna ke objek yang dipilih atau menetapkan warna gambar jika tidak ada objek yang dipilih. Tekan Escape untuk membuang draf. Perubahan ukuran huruf langsung menyesuaikan tampilan draf. Ctrl+Enter menyimpan teks dengan ukuran yang dipilih. Seret sudut untuk mengubah ukuran teks secara proporsional. Sudut yang berlawanan tetap di tempatnya dan teks tidak terbalik. Kata yang terlalu panjang mengisi sisa baris sebelum berpindah ke baris berikutnya. Urutan teks dari kanan ke kiri tetap sama saat disimpan atau diubah lebarnya. Teks dapat berganti baris setelah tanda hubung. Garis bawah dan coretan terlihat sejak karakter pertama diketik dalam kotak baru.
3. Sebagai pemilik, buka Berbagi dan berikan akses baca atau tulis. Penerima hanya-baca dapat menggeser dan memperbesar tampilan, tetapi tidak menyunting. Buka berbagi tautan melalui tautan yang diberikan agar Cognis memeriksa akses.
4. Administrator dapat memeriksa kesiapan dan daftar papan:

```sh
cognisctl modules:nextcloud-whiteboard:ping
cognisctl modules:nextcloud-whiteboard:whiteboards
```

Administration → Whiteboards menyediakan filter Semua, Aktif, dan Bermasalah serta penghapusan dengan konfirmasi. Penghapusan membuang isi tersimpan dan mencabut berbagi; pengganti yang dibuat kemudian adalah papan kosong, bukan pemulihan gambar terhapus.

## Hasil yang Diharapkan

Peserta berizin melihat papan bersama. Perubahan gambar tersinkronisasi; menggeser hanya memindahkan tampilan Anda. Menyimpan kanvas sementara membuat salinan yang dipertahankan.

## Pemecahan Masalah

Periksa jangkauan server, dukungan proksi websocket, dan kunci saat persiapan gagal. Akses hanya-baca menyembunyikan tindakan sunting; minta akses tulis kepada pemilik.
