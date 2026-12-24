# FINTRACK Personal v1.1.2 — Format nominal otomatis

## Fitur baru
Semua kolom nominal yang dibuat melalui formulir menggunakan pemisah ribuan titik saat pengguna mengetik. Contoh:
- Ketik `1500` → tampil `1.500`
- Ketik `1500000` → tampil `1.500.000`
- Nilai yang dikirim ke Google Apps Script tetap angka murni `1500000`, bukan teks berformat.

Fitur ini berlaku untuk nominal transaksi, saldo rekening, anggaran, target, utang/piutang, dan aset yang menggunakan field nominal.

## Update
1. Buat backup FINTRACK.
2. Buka proyek Apps Script yang sama.
3. Ganti `Code.gs` dan HTML `Index` dengan file v1.1.2.
4. Simpan.
5. Jalankan `setupFintrack()` pada proyek yang sama.
6. Pastikan spreadsheet database tetap spreadsheet lama.
7. Deploy → Manage deployments → Edit → New version → Deploy.
8. Refresh aplikasi.

Tidak perlu membuat database baru. Jangan menghapus spreadsheet lama atau Script Property FINTRACK_SPREADSHEET_ID.

## Uji
Buka Catat Transaksi, ketik `1500000`. Layar harus menampilkan `1.500.000`. Simpan transaksi uji dan periksa Google Sheets: kolom amount harus menyimpan angka 1500000.
