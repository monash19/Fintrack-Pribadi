# Panduan Instalasi FINTRACK v1.0

## A. Buat proyek Apps Script
1. Buka https://script.google.com menggunakan akun Google yang akan menjadi pemilik database.
2. Klik **New project**.
3. Ubah nama proyek menjadi `FINTRACK`.
4. Buka file `Code.gs` bawaan, hapus isinya, lalu tempel seluruh isi `Code.gs` dari paket.
5. Klik tombol `+` di samping Files → **HTML**. Beri nama persis `Index`.
6. Tempel isi `Index.html` ke file tersebut. Nama file harus `Index` (tanpa `.html` saat dibuat di editor Apps Script).

## B. Inisialisasi database
1. Pilih fungsi `setupFintrack` pada dropdown fungsi.
2. Klik **Run**.
3. Berikan izin yang diminta Google (Sheets dan Drive diperlukan untuk database dan backup).
4. Setelah berhasil, buka **Execution log**. Fungsi mengembalikan URL Google Sheets database. Jika log tidak menampilkan objek, buka Google Drive dan cari `FINTRACK Database`.
5. Jangan menghapus spreadsheet database. Semua data aplikasi tersimpan di sana.

## C. Deploy sebagai aplikasi web
1. Klik **Deploy → New deployment**.
2. Pilih ikon roda gigi / jenis deployment **Web app**.
3. Execute as: **Me**.
4. Who has access: pilih **Only myself** untuk penggunaan pribadi terlebih dahulu. Jika perlu akses pihak lain, evaluasi pengaturan akses dan keamanan sebelum mengubahnya.
5. Klik **Deploy**, selesaikan otorisasi, lalu buka URL Web app.
6. Di HP, buka URL melalui Chrome/Safari → menu browser → **Add to Home Screen** / **Tambahkan ke Layar Utama**.

## D. Penggunaan pertama
1. Di halaman Rekening, tambahkan rekening bank/e-wallet/kas untuk keuangan pribadi.
2. Isi saldo awal sesuai saldo aktual pada tanggal mulai penggunaan.
3. Catat transaksi setelah tanggal saldo awal tersebut. Jangan memasukkan transaksi lama yang sudah tercakup dalam saldo awal karena akan menggandakan saldo.
4. Buat anggaran per kategori dan periode `YYYY-MM`.
5. Buat target tabungan, catatan utang/piutang, dan aset.
6. Periksa laporan bulanan secara berkala.

## E. Aturan pencatatan
- Pemasukan menambah saldo rekening sumber.
- Pengeluaran mengurangi saldo rekening sumber.
- Transfer mengurangi rekening asal dan menambah rekening tujuan dengan nominal yang sama; transfer bukan pendapatan/pengeluaran.
- Transaksi harus dicatat pada ruang keuangan yang sama dengan rekening terkait.
- Untuk pembayaran utang/piutang, catat transaksi kas secara terpisah dan perbarui nilai pembayaran pada catatan utang/piutang. Hindari menghitung pembayaran dua kali dalam laporan biaya.
- Anggaran saat ini menggunakan kategori dan periode bulanan.

## F. Update kode
Setiap perubahan kode: simpan file, lalu Deploy → Manage deployments → Edit (ikon pensil) → pilih **New version** → Deploy. URL deployment biasanya tetap sama.

## G. Keamanan dan backup
- Gunakan akun Google pribadi/organisasi yang aman dan aktifkan verifikasi dua langkah.
- Jangan membagikan URL web app atau spreadsheet database secara publik.
- Untuk penggunaan satu orang, gunakan akses **Only myself**.
- Buat backup secara berkala melalui menu **Backup & Data**. File JSON dibuat di Google Drive.
- Uji backup dan simpan salinan di lokasi aman. Versi ini belum menyediakan restore otomatis dari file JSON.

## H. Batasan versi 1.0
- Google Apps Script dan Google Sheets mempunyai kuota serta batas kapasitas; “tanpa batas” tidak berarti tanpa batas teknis.
- Versi ini belum mengimplementasikan login multi-user dan hak akses berbeda untuk staf.
- Belum tersedia unggah foto nota, pengingat email/WhatsApp, integrasi bank, rekonsiliasi otomatis, dan forecasting berbasis pola historis.
- Laporan arus kas menggunakan transaksi yang dicatat; saldo aset dan utang non-kas tidak otomatis masuk ke saldo rekening.
- Untuk pembukuan usaha formal, dibutuhkan pengembangan bagan akun, jurnal berpasangan, buku besar, neraca, laba rugi, dan arus kas sesuai standar yang berlaku.

## I. Troubleshooting
- **Database belum dibuat**: jalankan `setupFintrack()` sekali dari editor Apps Script.
- **Function not found / Index not found**: pastikan nama file HTML adalah `Index`.
- **Perubahan kode belum terlihat**: deploy versi baru dan refresh browser.
- **Tidak bisa menyimpan transaksi**: pastikan rekening telah dibuat untuk scope yang dipilih dan nominal lebih dari nol.

## Konfigurasi personal
Versi ini hanya untuk satu pengguna dan satu ruang keuangan pribadi (PERSONAL). Gunakan rekening/dompet pribadi yang Anda miliki. Tidak tersedia pemisahan usaha atau akses multi-user.
