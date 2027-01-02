# FINTRACK Personal v2.2.4 — Pemisahan Aksi Utang & Piutang

## Perubahan versi ini
- Tombol **Ubah** dan **Bayar** dipisahkan pada setiap catatan utang/piutang.
- **Ubah** hanya mengedit informasi catatan (jenis, pihak, nominal pokok, jatuh tempo, dan keterangan); jumlah yang sudah dibayar tidak diedit dari formulir ini.
- **Bayar** membuka formulir khusus pembayaran dengan informasi pihak, total pembayaran sebelumnya, dan sisa tagihan.
- Pembayaran sebagian maupun pelunasan memperbarui catatan utang/piutang yang sama menggunakan ID lama.
- Nominal pembayaran harus lebih dari nol dan tidak boleh melebihi sisa tagihan.
- Pembayaran tetap disinkronkan sebagai transaksi kas otomatis melalui mekanisme backend yang sudah ada.
- Tombol **Bayar** tidak ditampilkan jika catatan sudah lunas.

## Cara memperbarui tanpa menghapus data
1. Buat salinan spreadsheet database dan, bila memungkinkan, salinan project Apps Script sebagai cadangan.
2. Buka project Apps Script FINTRACK yang sedang digunakan.
3. Ganti seluruh isi file `Code.gs` dengan file `Code.gs` dari paket ini.
4. Ganti seluruh isi file `Index.html` dengan file `Index.html` dari paket ini.
5. Simpan perubahan.
6. Pilih **Deploy → Manage deployments**.
7. Edit deployment yang sedang digunakan, pilih **New version**, lalu klik **Deploy**.
8. Buka ulang aplikasi dan uji tombol **Ubah** serta **Bayar** pada satu catatan yang masih berjalan.

## Sangat penting
- **Jangan menjalankan `setupFintrack()` untuk pembaruan ini.**
- **Jangan menjalankan reset keuangan.**
- Jangan membuat spreadsheet database baru dan jangan mengganti Script Property `FINTRACK_SPREADSHEET_ID`.
- Versi ini menggunakan spreadsheet dan tabel yang sama. Kode tidak menghapus, mengosongkan, atau memindahkan catatan transaksi, utang/piutang, saldo, kategori, maupun pengaturan.
- Buat cadangan terlebih dahulu sebelum mengganti kode, sebagai langkah pengamanan standar.

## Alur pembayaran
Jika sisa tagihan Rp500.000 dan sudah dibayar Rp100.000, pengguna dapat menekan **Bayar** dan memasukkan pembayaran baru maksimal Rp400.000. Setelah berhasil, jumlah dibayar pada catatan yang sama bertambah sesuai nominal pembayaran, status menjadi **LUNAS** jika mencapai pokok, dan transaksi kas otomatis dibuat berdasarkan selisih pembayaran.

## Batas pengujian
Pemeriksaan sintaks JavaScript dilakukan secara lokal. Pengujian langsung terhadap spreadsheet, otorisasi Google, dan deployment akun pengguna tetap perlu dilakukan setelah pemasangan.
