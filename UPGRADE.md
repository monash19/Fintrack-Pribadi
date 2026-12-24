# FINTRACK Personal v1.1.1 — Stable update (tanpa PWA)

Paket ini memperbaiki FINTRACK Personal v1.0/v1.1 tanpa mengubah arsitektur. Tetap menggunakan Google Apps Script + Google Sheets, dibuka melalui URL Web App.

## Perbaikan
- Pencegahan pengiriman ganda dengan request ID idempoten di backend.
- Tombol Simpan dinonaktifkan selama permintaan berlangsung.
- Jika respons terlambat, pengiriman ulang memakai request ID yang sama.
- Edit transaksi.
- Batalkan transaksi (soft delete/VOID), sehingga dikeluarkan dari saldo dan laporan tetapi tetap ada jejak audit.
- Pulihkan transaksi yang dibatalkan.
- Penulisan baris mengikuti urutan header aktual spreadsheet, aman untuk kolom migrasi yang ditambahkan.
- Konfirmasi berhasil ditampilkan segera setelah backend mengonfirmasi simpan; refresh tampilan berjalan setelahnya.
- Versi aplikasi diperbarui tanpa menghapus pengaturan lain.

## Cara update database lama
1. Buka FINTRACK lama dan buat backup dari menu Backup & Data.
2. Buka spreadsheet database lama dan pastikan data transaksi terlihat.
3. Buka proyek Apps Script yang SAMA dengan deployment lama.
4. Ganti isi `Code.gs` dengan file dari paket ini.
5. Ganti isi HTML `Index` dengan file dari paket ini.
6. Simpan.
7. Jalankan `setupFintrack()` dari proyek yang sama.
8. Pastikan URL spreadsheet hasil fungsi sama dengan database lama.
9. Deploy → Manage deployments → Edit deployment yang lama → New version → Deploy.
10. Buka URL Web App lama dan refresh.

**Jangan** membuat proyek Apps Script baru, jangan menghapus Script Property `FINTRACK_SPREADSHEET_ID`, dan jangan menghapus spreadsheet lama. Jika URL database berubah atau fungsi setup membuat spreadsheet baru, hentikan proses sebelum memasukkan data.

## Tes wajib setelah update
1. Buat satu transaksi uji bernilai kecil dan simpan sekali.
2. Pastikan hanya satu baris transaksi baru yang tercatat.
3. Edit keterangan transaksi tersebut; pastikan ID transaksi tidak berubah.
4. Batalkan transaksi; pastikan saldo/laporan berkurang sesuai.
5. Buka Riwayat dibatalkan dan pulihkan; pastikan saldo kembali.
6. Lakukan pengujian double-click dengan transaksi uji lain; pastikan satu record saja.

## Catatan
Paket ini tidak menambahkan PWA. Gunakan langsung URL Google Apps Script Web App. Pada HP, pengguna tetap dapat memakai menu browser "Add to Home Screen" sebagai pintasan biasa, tetapi bukan PWA penuh.

Perbaikan kode sudah diperiksa secara statis. Pengujian langsung pada akun Google, deployment, dan spreadsheet pengguna tetap harus dilakukan setelah instalasi.
