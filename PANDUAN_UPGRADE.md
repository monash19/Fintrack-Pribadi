# FINTRACK Personal v2.2.0 — Reset Keuangan & Pengaturan

## Perubahan versi ini
- Menu **Backup** diganti menjadi **Pengaturan**.
- Pengaturan saldo awal, tanggal mulai pencatatan, interval penyegaran dashboard, awal minggu, dan jenis transaksi default.
- Zona waktu dan mata uang ditetapkan ke Asia/Jakarta dan Rupiah (IDR).
- Pengelolaan kategori pemasukan/pengeluaran: kategori baru dapat ditambahkan dari halaman Pengaturan.
- Fitur **Reset keuangan lama** dengan konfirmasi dua tahap.
- Reset menghapus baris data transaksi (termasuk transaksi yang dibatalkan), utang/piutang, anggaran, target, aset, dan kunci idempotensi.
- Reset membuat satu akun bernama **Saldo Gabungan** dengan saldo awal yang dimasukkan pengguna.
- Kategori, preferensi aplikasi, struktur database, dan audit log tetap dipertahankan. Riwayat reset ditulis ke audit log.
- Pembayaran utang/piutang yang dicatat melalui perubahan jumlah dibayar menghasilkan transaksi otomatis pada arus kas.
- Penghitungan minggu mengikuti pilihan awal minggu pada Pengaturan.

## Pengaturan awal yang disarankan
- Saldo awal: Rp0 (atau isi jumlah uang yang benar-benar tersedia pada tanggal mulai).
- Tanggal mulai: tanggal Anda mulai menggunakan FINTRACK.
- Penyegaran dashboard: 60 detik.
- Awal minggu: Senin.
- Jenis transaksi default: Pengeluaran.
- Mata uang: Rupiah (IDR).
- Zona waktu: Asia/Jakarta.

## Cara memasang
1. Simpan salinan proyek Apps Script dan spreadsheet secara manual sebelum mengganti kode, jika Anda ingin mempertahankan arsip historis. Fitur backup aplikasi telah dihilangkan dari menu.
2. Ganti seluruh isi `Code.gs` dan `Index.html` dengan file dari paket ini.
3. Pada Project Settings Apps Script, atur Time zone menjadi `Asia/Jakarta`.
4. Jalankan `setupFintrack()` satu kali dari editor Apps Script dan berikan izin yang diminta.
5. Deploy ulang melalui **Manage deployments > Edit > New version**.
6. Buka aplikasi, masuk ke **Pengaturan**, periksa saldo awal dan preferensi.
7. Untuk memulai dari nol, masukkan saldo awal, ketik persis `RESET FINTRACK`, lalu konfirmasi. Reset tidak dapat dibatalkan.

## Dampak reset
- Data transaksi lama, termasuk transaksi berstatus dibatalkan, dihapus dari tabel transaksi.
- Catatan utang/piutang, anggaran, target, aset, dan token idempotensi dihapus.
- Akun lama diganti dengan satu akun **Saldo Gabungan**.
- Kategori, preferensi, spreadsheet database, dan audit log tidak dihapus.
- Setelah reset, dashboard dan laporan dimulai dari transaksi baru. Saldo awal akan menjadi dasar saldo gabungan.

## Catatan teknis dan batas pengujian
- Laporan dan dashboard dihitung dari data transaksi yang tersimpan; tidak ada rekap bulanan duplikat.
- Pembaruan dashboard dilakukan saat data dimuat, setelah penyimpanan, saat tab aktif kembali, dan sesuai interval yang dipilih.
- Pembayaran utang/piutang dicatat sebagai transaksi kas otomatis berdasarkan selisih perubahan jumlah yang sudah dibayar.
- Pengujian sintaks JavaScript dilakukan secara lokal. Pengujian runtime terhadap spreadsheet, otorisasi Google, dan deployment milik pengguna tetap harus dilakukan setelah pemasangan.
