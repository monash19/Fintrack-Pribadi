# FINTRACK v1.0 — Google Apps Script + Google Sheets

## Isi paket
- `Code.gs` — backend, pembuatan database, validasi, transaksi, laporan, backup.
- `Index.html` — antarmuka responsif HP/desktop.
- `INSTALLATION.md` — panduan pemasangan dan batasan versi.

## Ringkasan fitur yang sudah aktif
- Pencatatan keuangan PERSONAL untuk satu pengguna.
- Rekening/dompet pribadi dan saldo awal.
- Pemasukan, pengeluaran, transfer antar rekening.
- Anggaran bulanan per kategori.
- Target keuangan dan progres.
- Utang/piutang dengan pembayaran tercatat.
- Daftar aset.
- Dashboard dan laporan bulanan/tahunan/seluruh riwayat.
- Ekspor CSV transaksi dari laporan.
- Backup seluruh tabel ke JSON di Google Drive.
- Audit log perubahan.

## Catatan penting
Versi ini adalah fondasi operasional awal. Belum ada autentikasi multi-user granular, unggah bukti transaksi, impor/restore backup otomatis, forecast terjadwal, rekonsiliasi bank, atau akuntansi double-entry penuh. Jangan gunakan untuk menggantikan sistem akuntansi resmi tanpa pengujian dan review akuntan.

## Konfigurasi penggunaan
FINTRACK v1.0 Personal ditujukan untuk satu pengguna dan satu ruang pencatatan PERSONAL. Tidak ada modul pemisahan usaha atau akses multi-user.
