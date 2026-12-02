# SiDANDI Mobile

Companion App **React Native (Expo + TypeScript)** untuk **SiDANDI** yang terintegrasi langsung dengan REST API backend **SiDANDI Web**.

## Fitur MVP Terimplementasi
- **Login 2 Tahap + 2FA TOTP + Trusted Device** (`expo-secure-store`) + konfigurasi Server URL fleksibel.
- **Multi-Company Switcher (NKP ↔ PHL)** dengan injeksi otomatis header `X-Company-Id` dan indikator **Admin Sementara (JIT)**.
- **5 Bottom Tabs Adaptif per Role (`dev` / `admin` / `user`)**:
  1. **Beranda**: Ringkasan jumlah arsip, pending approval, & arsip terbaru.
  2. **Arsip**: Cari, filter jenis/milik saya, **Preview PDF** & **Unduh/Share (.docx)** via native cache + Share Sheet, serta pengajuan akses.
  3. **Approval**: Inbox persetujuan **Akses Arsip**, **Admin Sementara (JIT)**, dan **Peminjaman Tenaga Ahli KSO**.
  4. **Direktori**: Lookup read-only **Pegawai / Tenaga Ahli** (SKK & status KSO) dan **Proyek**.
  5. **Profil**: Info akun, toggle Tema Gelap/Terang, status 2FA & cabut Trusted Devices, form ajukan JIT, daftar **User Online** (Admin/DEV), dan Logout.

## Menjalankan Proyek
```bash
npm install
cp .env.example .env    # isi EXPO_PUBLIC_API_BASE_URL dengan URL backend SiDANDI
npm start               # buka lewat Expo Go di Android/iOS
```

## Verifikasi Kode
```bash
npm run typecheck       # cek TypeScript strict
npm test                # jalankan unit test SDK backend MVP
```
