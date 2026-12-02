# Dokumentasi Perjalanan Development — SiDANDI Mobile

> Dokumen ini mencatat progres pengembangan, inventaris modul, status fitur, kendala teknis, serta panduan menjalankan *live server* untuk aplikasi **SiDANDI Mobile** (React Native + Expo + TypeScript).

---

## 1. Ringkasan Status Proyek Saat Ini

| Aspek | Status | Keterangan |
|---|---|---|
| **Repositori GitHub** | ✅ Aktif | `https://github.com/Dandi0506/SiDANDI-Mobile.git` (branch `main`, commit `7758cdb`) |
| **Arsitektur & Kontrak API** | ✅ Selesai | Selaras dengan REST API **SiDANDI Web** (`docs/MOBILE_UI_ARCHITECTURE.md`) |
| **Layer SDK & Service Backend** | ✅ Selesai | 6 service + HTTP client terpusat + 5 unit test SDK |
| **UI MVP (6 Layar + Navigasi)** | 🟡 ~80% | Login, Beranda, Arsip, Approval, Direktori, Profil sudah terbangun; sebagian fitur SDK belum terhubung ke UI |
| **Live Server / Expo Go** | 🔴 Belum Jalan | `node`/`npm` belum tersedia di PATH lokal & `node_modules` belum terinstall |
| **QA & Perbaikan Review** | ⏳ Menunggu | Ditemukan beberapa bug/edge-case & optimasi dari hasil *code review* |

---

## 2. Lini Masa Perjalanan Development

### Tahap 1 — Perancangan Arsitektur & Kontrak API
- Menetapkan positioning **SiDANDI Mobile** sebagai *Companion App* (fokus pada Arsip, Approval, dan Direktori read-only) terpisah dari **SiDANDI Web** (workspace produksi DOCX/OCR/Excel).
- Menyusun dokumen arsitektur di `docs/MOBILE_UI_ARCHITECTURE.md` yang memetakan 5 tab navigasi utama, alur autentikasi 2FA + *Trusted Device*, isolasi multi-perusahaan (`X-Company-Id`), serta pemetaan endpoint backend.

### Tahap 2 — Pembangunan Core SDK & Penyimpanan Aman
- Membangun HTTP client terpusat (`src/api/client.ts`) dengan dukungan:
  - Injeksi otomatis `Authorization: Bearer <token>` dan `X-Company-Id`.
  - Timeout request + `AbortSignal` dan parsing error standar (`ApiError`).
  - Deteksi `401` otomatis (*Single Active Session*) lewat callback `onSessionExpired`.
  - Dukungan unduh file biner (`requestBinary`) untuk PDF preview dan DOCX.
- Menyusun kontrak TypeScript lengkap (`src/api/types.ts`) dan 6 modul service (`src/services/`):
  - `authService.ts` (health, login 2 tahap, logout)
  - `companyService.ts` (konteks perusahaan & role efektif)
  - `archiveService.ts` (list, preview PDF, download DOCX, upload, update, delete, request & resolve akses)
  - `approvalService.ts` (JIT elevation & peminjaman tenaga ahli KSO)
  - `directoryService.ts` (pegawai/TA, proyek, user online, heartbeat/offline)
  - `profileService.ts` (profil, update password, status/setup/verify/disable 2FA, cabut *trusted devices*)
- Menyusun penyimpanan terenkripsi (`src/storage/secureStorage.ts`) berbasis `expo-secure-store` dan factory SDK (`src/index.ts`).
- Menulis 5 unit test SDK di `tests/mvp-backend-sdk.test.ts`.

### Tahap 3 — Pembangunan UI MVP & State Global
- Menyiapkan state global (`src/context/AppContext.tsx`) untuk sesi login, URL server dinamis, multi-company switcher (`NKP` ↔ `PHL`), tema Gelap/Terang (`src/theme/colors.ts`), tab aktif, dan badge jumlah approval pending.
- Membangun komponen navigasi bersama:
  - `src/components/TopBar.tsx` (switcher perusahaan + banner status Admin Sementara / JIT)
  - `src/components/BottomTabBar.tsx` (5 tab + badge notifikasi Approval)
- Membangun 6 layar utama (`src/screens/`):
  1. `LoginScreen.tsx` — Login 2 tahap (kredensial → TOTP 6 digit + *Trust Device*) dan pengaturan alamat backend.
  2. `BerandaScreen.tsx` — Ringkasan KPI (total arsip & pending approval/pengajuan) dan daftar 5 arsip terbaru.
  3. `ArsipScreen.tsx` — Pencarian, filter jenis dokumen & *Milik Saya*, detail dokumen (bottom sheet), pratinjau PDF & unduh/share DOCX (`src/utils/fileActions.ts`), serta form pengajuan akses.
  4. `ApprovalScreen.tsx` — Inbox adaptif per role (`dev`: Arsip/JIT/KSO, `admin`: Arsip/KSO, `user`: status pengajuan sendiri).
  5. `DirektoriScreen.tsx` — Daftar Pegawai/TA (SKK, status, info KSO) dan Proyek (PIC, periode, progress bar).
  6. `ProfilScreen.tsx` — Info akun, toggle Tema Gelap/Terang, status 2FA & cabut perangkat terpercaya, form pengajuan JIT (`user`), daftar User Online (`admin`/`dev`), dan Logout.

### Tahap 4 — Inisialisasi Repository, Code Review & Push ke GitHub (2 Desember 2026)
- Melakukan *code review* menyeluruh terhadap seluruh codebase (lihat daftar temuan di Bagian 5).
- Menambahkan `*.zip` ke `.gitignore` agar arsip lokal `SiDANDI-Mobile.zip` tidak ikut ter-commit.
- Inisialisasi Git di workspace `D:\DANDI` (branch `main`), commit awal (`7758cdb`, 32 file), dan push ke `https://github.com/Dandi0506/SiDANDI-Mobile.git`.

### Tahap 5 — Penyelarasan Kontrak API SiDANDI Web & Perbaikan Code Review (2 Desember 2026)
- Melakukan audit lintas-repo terhadap `preview-server.mjs` di `SiDANDI.git` (read-only) dan memperbaiki 4 ketidakcocokan kontrak API:
  - `profileService.get2faStatus()` kini membaca field `policy` dari backend (sebelumnya `rolePolicy`).
  - `profileService.disable2fa()` kini mengirim `{ currentPassword }` sesuai ekspektasi backend.
  - `ApprovalScreen` & `BerandaScreen` kini menampilkan inbox approval arsip masuk bagi **Author** non-admin (`user`) sesuai otorisasi backend.
  - `ApprovalScreen` kini membatasi tombol `Setujui KSO` / `Tolak` khusus untuk Admin perusahaan pemilik (`ownerCompanyId`) atau `dev`, dan `Tandai Dikembalikan` khusus untuk pemilik/peminjam.
- Memperbaiki keamanan & keandalan:
  - `secureStorage` memakai `WHEN_UNLOCKED_THIS_DEVICE_ONLY`, `deviceToken` dibersihkan saat ganti server URL atau revoke semua perangkat, peringatan HTTP non-HTTPS di `LoginScreen`, serta guard `handleSessionExpired` dan sinkronisasi `switchCompany` di `AppContext`.
  - Debounce + guard stale-response pada pencarian `ArsipScreen` dan `DirektoriScreen`, filter proyek client-side tanpa refetch tiap ketikan, cache preview PDF berbasis `id + updatedAt`, guard timestamp `lastSeen` di `ProfilScreen`, clamp progress bar `0..100%`, `KeyboardAvoidingView` pada modal `ArsipScreen`, dan perbaikan backdrop modal `TopBar`.
- Menambah unit test kontrak 2FA (`policy` & `currentPassword`) di `tests/mvp-backend-sdk.test.ts`.

---

## 3. Matriks Status Fitur MVP

| Fitur | SDK / Service | UI Layar | Catatan |
|---|:---:|:---:|---|
| Login + 2FA TOTP + Trusted Device | ✅ | ✅ | Perlu penanganan `requires2faSetup` |
| Konfigurasi URL Server di Login | ✅ | ✅ | Belum ada tombol tes koneksi (`/api/health`) |
| Multi-Company Switcher (`NKP` ↔ `PHL`) | ✅ | ✅ | Perlu sinkronisasi role sebelum screen refetch |
| Indikator Admin Sementara (JIT) | ✅ | ✅ | Tampil di `TopBar` |
| Beranda (Ringkasan & Arsip Terbaru) | ✅ | ✅ | Perlu hitung pending request untuk Author non-admin |
| Arsip (Cari, Filter, Request Akses) | ✅ | ✅ | Perlu debounce search & reset catatan modal |
| Preview PDF & Unduh/Share DOCX | ✅ | ✅ | Masih via Share Sheet & base64 di JS; belum cache per `id+updatedAt` |
| Approval Akses Arsip | ✅ | 🟡 | Baru tampil untuk `admin`/`dev`, belum untuk Author `user` |
| Approval Admin Sementara (JIT) | ✅ | 🟡 | Sudah bisa ACC/Tolak/Cabut, belum ada override durasi menit |
| Approval & Return KSO | ✅ | ✅ | Lengkap untuk `admin`/`dev` |
| Direktori Pegawai/TA & Proyek | ✅ | ✅ | Perlu debounce, `FlatList`, dan clamp nilai progress |
| Profil: Tema Gelap/Terang & Logout | ✅ | ✅ | Tersimpan di `SecureStore` |
| Profil: Ajukan JIT & Cabut Trusted Device | ✅ | ✅ | Perlu hapus `deviceToken` lokal saat revoke |
| Profil: User Online | ✅ | ✅ | Perlu guard tanggal `lastSeen` & kirim `heartbeat` |
| Profil: Edit Nama, Ganti Password, Setup/Disable 2FA | ✅ | ❌ | Service sudah siap, UI belum dibuat |
| Biometric Lock & Offline Banner | ❌ | ❌ | Direncanakan di Fase 1 lanjutan / Fase 2 |

---

## 4. Panduan Menjalankan Live Server (Lokal)

Saat pemeriksaan terakhir di lingkungan ini, **Node.js (`node` / `npm`) belum terpasang di PATH** dan folder **`node_modules/` belum ada**, sehingga *live server* Expo belum dapat dijalankan.

Ikuti langkah berikut untuk menjalankan live server:

### 1. Install Node.js
- Unduh dan install **Node.js LTS (v22.x atau lebih baru)** dari https://nodejs.org/
- Tutup dan buka ulang terminal (PowerShell / VS Code), lalu pastikan terdeteksi:
  ```powershell
  node -v
  npm -v
  ```

### 2. Install Dependency Proyek
Jalankan di folder proyek (`D:\DANDI`):
```powershell
npm install
```

### 3. Konfigurasi Alamat Backend (`.env`)
Salin `.env.example` menjadi `.env`:
```powershell
Copy-Item .env.example .env
```
Lalu isi `EXPO_PUBLIC_API_BASE_URL` di `.env`:
- **Jika backend sudah online (Render):** `EXPO_PUBLIC_API_BASE_URL=https://sidandi.onrender.com`
- **Jika backend jalan lokal di PC:** gunakan IP LAN PC (bukan `localhost`), misal `EXPO_PUBLIC_API_BASE_URL=http://192.168.1.10:3001`, dan pastikan HP + PC berada di Wi-Fi yang sama.

### 4. Verifikasi Kode & Jalankan Live Server
```powershell
npm run typecheck    # cek error TypeScript
npm test             # jalankan unit test SDK
npm start            # jalankan Expo Dev Server (live server)
```
- Jika ingin tes di HP fisik: install aplikasi **Expo Go** (Android/iOS), lalu scan QR code yang muncul di terminal.
- Jika HP tidak satu jaringan Wi-Fi dengan PC, gunakan mode tunnel:
  ```powershell
  npx expo start --tunnel
  ```
- Jika ingin preview cepat di browser (opsional, beberapa API native seperti `expo-secure-store` / `expo-sharing` terbatas di web):
  ```powershell
  npm run web
  ```

---

## 5. Backlog Perbaikan (Hasil Code Review)

### Prioritas Tinggi
- [x] **Perbaiki ketidakcocokan kontrak API dengan `SiDANDI Web` (`preview-server.mjs`):**
  - `GET /api/profile/2fa` (`policy` → `rolePolicy`), `POST /api/profile/2fa/disable` (`currentPassword`), inbox approval arsip untuk **Author** non-admin (`user`), dan pembatasan aksi `approve`/`reject` KSO untuk Admin pemilik (`ownerCompanyId`) / `dev`.
- [x] Scope/bersihkan `deviceToken` saat ganti server URL atau saat revoke semua perangkat terpercaya; tambahkan opsi keychain `WHEN_UNLOCKED_THIS_DEVICE_ONLY`.
- [x] Amankan parsing `lastSeen` di `ProfilScreen` agar tidak crash (`RangeError`) jika timestamp tidak valid.
- [x] Tambahkan peringatan jika pengguna memakai server `http://` (non-HTTPS).
- [ ] Tambahkan UI penuh Setup/Verify/Disable 2FA di `ProfilScreen` (banner pengingat `requires2faSetup` sudah tampil).

### Prioritas Menengah
- [x] Tambahkan *debounce* + guard stale-response pada pencarian di `ArsipScreen` dan `DirektoriScreen` (proyek difilter client-side tanpa refetch).
- [x] Tunggu `refreshCompanyContext()` selesai sebelum memicu ulang fetch di screen saat ganti perusahaan.
- [x] Cache preview PDF berbasis `doc.id` + `doc.updatedAt` di `ArsipScreen` / `fileActions.ts`.
- [x] Perbaiki UX modal: tutup sheet `TopBar` hanya saat klik backdrop, reset `requestNote` dan tambah `KeyboardAvoidingView` di modal `ArsipScreen`, serta clamp progress bar `0..100%` di `DirektoriScreen`.
- [x] Memoize `AppContext` value & guard `handleSessionExpired` dari panggilan ganda.
- [ ] Migrasi `arrayBufferToBase64` ke `FileSystem.downloadAsync` & migrasi daftar panjang ke `FlatList`.

### Prioritas Rendah & Fase 2
- [ ] Hubungkan UI untuk: tombol *Tes Koneksi* (`/api/health`), Edit Profil & Ganti Password, override durasi menit JIT, dan `sendHeartbeat`.
- [ ] Perluas unit test SDK (timeout, network error, non-JSON 502 error, `profileService`, `directoryService`).
- [ ] Fase 2 (butuh update backend Web): pemisahan sesi `web` vs `mobile`, Push Notification (FCM/APNs), Log Aktivitas, dan pagination server-side.
