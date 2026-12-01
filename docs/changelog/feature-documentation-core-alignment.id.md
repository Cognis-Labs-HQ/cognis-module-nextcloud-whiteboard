# Dokumentasi dan Kontrak Host

**Cabang Fitur:** feature-documentation-core-alignment

## Struktur Panduan Kontributor Bersama

Panduan kontributor mengikuti acuan X SSO yang telah digabungkan, dengan persyaratan khusus modul di bagian tersendiri. Kerangka penulisan dan validasi dokumentasi memakai struktur yang sama untuk setiap jenis dokumen. Format XML memakai indentasi empat spasi tanpa mengubah nilai terjemahan. Validasi metadata rute mewajibkan keterangan jalur dan akses secara eksplisit; pemeriksaan keamanan khusus modul yang sudah ada tetap dipertahankan.

## Templat Penulisan per Jenis

Kerangka kontributor menyebut README, USAGE, dan TECHNICAL pada judul serta petunjuk penulisan yang terlihat. Setiap bagian menjelaskan pembaca dan isi yang diperlukan. Validasi menolak penanda penulisan yang belum diisi dalam dokumen terbit, termasuk komentar dan contoh kode; pengujian juga menolak petunjuk berulang atau untuk jenis dokumen yang keliru.

## Dokumentasi Khusus Modul

Tampilan Info, Penggunaan, dan Teknis menjelaskan tugas, penyiapan, antarmuka publik, dan batas operasional modul ini dalam empat bahasa. Penggunaan memuat prosedur dan hasil; Teknis mencantumkan kolom administrator, sintaks perintah terpasang, dan sumber milik modul. Tautan Marketplace menuju bundel yang sama. Validasi menolak teks pengisi dan membandingkan kolom serta perintah dengan manifes dan registrasi CLI sebenarnya.

## Dokumentasi terstruktur

Info, Penggunaan, dan Teknis menjadi keluarga dokumen terlokalisasi lengkap yang dideklarasikan manifes modul. Pengantar pengguna, prosedur praktis, serta kontrak API/konfigurasi memiliki tampilan terpisah. Pemeriksaan ketat susunan, referensi, dan nama berkas berjalan dalam pengujian mandiri serta CI. Tautan sumber mengikuti cabang bawaan; label tautan changelog memakai referensi komit singkat.

## Diagnostik gateway

Diagnostik runtime memakai gerbang logging host beserta kebijakan keluarannya. Laporan perintah memakai aliran terminal, dan pemeriksaan konsol native mencakup JavaScript modul, alias, serta akses terhitung. Kepemilikan penyedia, otorisasi, dan identitas penyelesaian tutorial tetap dipertahankan.

## Nama binding deskriptif

Validasi nama berbasis pohon sintaks memindai sumber JavaScript dan TypeScript, perkakas, pengujian, dan fixture tanpa daftar pengecualian lama atau pengecualian per berkas. Pemeriksaan mencakup binding waktu jalan, label parameter tanda tangan, anggota privat, serta nama tipe dan metode gabungan milik komponen. Bentuk singkat lazim tetap sah sebagai nama langsung seperti `db`, `this.db`, `args`, dan LDAP `dn`. Nama gabungan memperluas singkatan selain satuan ukuran, termasuk nama dari upstream: `DatabaseExecutor`, `KeyringDatabaseExecutor`, `createDatabaseExecutor`, `baseDistinguishedName`, dan `registerStaticDirectory`. Singkatan tidak jelas, pengganti bernomor, dan penggunaan binding yang diabaikan menggagalkan validasi. `_` yang tidak digunakan dan tidak diekspor, `id`, serta penghitung aritmetika `i`/`j`/`k` mempertahankan peran yang ditentukan. Parameter tipe generik, nama dependensi/platform kanonis, dan kunci muatan publik mempertahankan kontraknya. Deklarasi API, impor, ekspor, dan pemanggil milik komponen memakai nama yang konsisten; alias yang hanya mengganti nama, termasuk alias tipe, menggagalkan validasi. Fixture regresi melindungi perbedaan nama langsung/gabungan dan API platform kanonis. Manual teknis terlokalisasi, petunjuk kontribusi, versi modul, berkas kunci, dan hash paket diselaraskan. Token satuan ukuran seperti `ms`, `sec`, `px`, `rad`, dan `deg` tetap disingkat dalam nama gabungan; perluasan nama waktu dan piksel dikembalikan ke bentuk seperti `INVITE_EXPIRY_MS`, `timeoutMs`, dan `widthPx`. Fixture regresi menegakkan pengecualian satuan tanpa mengizinkan kata tetangga yang tidak jelas.

## Komit

- [c0dde31](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/c0dde315cdeeadec8ff3a04b675bac27cb2c7a10)
- [4ab4b9e](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/4ab4b9e56f66725ebbba6e68119315d88746bf83)
- [47e398a](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/47e398a31fbdaf984827cc0934102f60ee8b2836)
- [4b2745a](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/4b2745a8cbb3be64b2a0079931350cfbea63dadb)
- [33e5b34](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/33e5b3468e3ad19a327401320b39864cec12fba1)
- [14b57cf](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/14b57cf2c76b2ea638368f7a5a5356b3822d5e9c)
- [b5d12ac](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/b5d12ac9acdcda84e6ecbf39f7dd68cbc811528c)
- [aeb4b77](https://github.com/Cognis-Labs-HQ/cognis-module-nextcloud-whiteboard/commit/aeb4b776af9c7e7e41d70da86e4f0d6354a1b366)
