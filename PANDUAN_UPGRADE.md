# FINTRACK Personal v2.1.0 — Dark Finance Dashboard

## Perubahan tampilan dan pemantauan
- Dashboard menggunakan tema dark navy dengan aksen turquoise/neon green mengikuti referensi visual.
- Saldo gabungan tetap menjadi satu angka; saldo rekening dan uang tunai tidak ditampilkan terpisah.
- Ringkasan menampilkan pemasukan dan pengeluaran bulan berjalan.
- Panel pemakaian uang menampilkan pengeluaran hari ini, minggu berjalan (Senin–Minggu), dan bulan berjalan.
- Grafik membandingkan pemasukan dan pengeluaran enam bulan terakhir.
- Grafik harian memperlihatkan pengeluaran setiap hari pada minggu berjalan.
- Alokasi pengeluaran menampilkan kategori, nominal, dan persentase.
- Laporan bulanan otomatis dihitung ketika halaman dibuka dan ketika bulan/tahun dipilih; tidak ada tombol "Tampilkan laporan".
- Dashboard diperbarui setelah transaksi berhasil disimpan, saat halaman kembali aktif, dan setiap 60 detik selama dashboard terbuka.

## Upgrade
1. Buat salinan spreadsheet database FINTRACK lama sebagai cadangan.
2. Ganti isi file `Code.gs` dan `Index.html` pada proyek Apps Script dengan file versi ini.
3. Pastikan zona waktu proyek Apps Script disetel ke `Asia/Jakarta` (Project Settings > Time zone), agar perhitungan hari dan minggu sesuai waktu lokal.
4. Jalankan `setupFintrack()` sekali dari editor Apps Script dan berikan izin yang diminta.
5. Deploy ulang sebagai Web App melalui Manage deployments > Edit > New version.
6. Buka aplikasi, lalu periksa saldo gabungan, transaksi, serta laporan.

## Catatan data dan pembaruan
- Data transaksi tetap disimpan di Google Sheets. Perhitungan dashboard/laporan dilakukan dari transaksi aktif yang tersimpan; tidak dibuat sheet rekap bulanan terpisah.
- Pembaruan otomatis berlaku setelah transaksi disimpan melalui aplikasi. Perubahan manual langsung di Google Sheets akan terlihat pada pemuatan ulang/penyegaran berikutnya.
- Dashboard melakukan penyegaran berkala setiap 60 detik selama halaman dashboard terbuka. Ini bukan sinkronisasi bank otomatis.
- Sheet aset, target, dan anggaran lama tidak dihapus permanen oleh paket ini; data lama tetap aman di spreadsheet. Modulnya tidak ditampilkan pada menu utama.
- Saldo gabungan menghitung jumlah saldo awal seluruh akun aktif ditambah pemasukan dan dikurangi pengeluaran aktif. Transfer antar rekening tidak mengubah saldo gabungan.
- Gunakan satu akun kas utama untuk pencatatan baru. Akun lama tetap tersimpan sebagai bagian dari data historis; jangan menghapus atau mengubah saldo awal tanpa memeriksa transaksi lama.

## Batas pengujian
File telah diperiksa secara sintaks JavaScript. Pengujian langsung terhadap spreadsheet dan deployment Apps Script milik pengguna tetap perlu dilakukan setelah pemasangan.
