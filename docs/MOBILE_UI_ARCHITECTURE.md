# MOBILE UI ARCHITECTURE & DEVELOPMENT PLAN — SiDANDI Monitor (`SiDANDI-Mobile`)

> Dokumen hidup (living document) untuk mencatat arah pengembangan, struktur UI, arsitektur navigasi, dan integrasi **SiDANDI Monitor** (repositori `SiDANDI-Mobile`) yang terintegrasi dengan kontrak API backend **SiDANDI**.
>
> **Status Audit Enterprise (Gate AUDIT-2, AUDIT-5, AUDIT-6 PASS):** Kontrak 2FA (`Setup2faScreen` + `scope=2fa_setup_only`), tenant isolation (`activeCompanyId = null` default + per-tenant cache wipe), streaming download + `ETag`, `ApiError.code` + `429 Retry-After`, `FlatList` arsip, target sentuh >= `44dp`, kontras WCAG AA, serta isolasi `deviceToken` per-username telah aktif dan terverifikasi.

---

## 1. Visi & Positioning Produk

- **Peran SiDANDI Web (Desktop)**: Workspace produksi utama (penyusunan DOCX, manajemen template, ekstraksi SKK, OCR KTP/NPWP/Ijazah, parsing Excel Invoice).
- **Peran SiDANDI Mobile (HP)**: **Companion App** untuk mobilitas — fokus pada **akses cepat dokumen arsip**, **approval instan**, dan **lookup direktori** saat rapat atau di lapangan.
- **Prinsip Isolasi Repo**: SiDANDI Mobile dikembangkan di repository terpisah (`https://github.com/Dandi0506/SiDANDI-Mobile.git`, workspace lokal `/home/antigravity/SiDANDI-Mobile`) dari SiDANDI Web (`/home/antigravity/SiDANDI`, read-only referensi) agar tidak memicu konflik Git paralel maupun `autoDeploy` Render Web.

---

## 2. Ruang Lingkup Fitur (Scope)

### Fase 1 — MVP (Kompatibel 100% dengan API SiDANDI Web Eksisting)
1. **Autentikasi & Keamanan**: Login, tantangan 2FA TOTP 6 digit, *Trusted Device* (`deviceToken` di Secure Storage), dan *Biometric Lock* lokal (sidik jari / Face ID).
2. **Konteks Multi-Perusahaan**: Switcher `NKP` ↔ `PHL` (`X-Company-Id`) + indikator *Role Efektif* & *Admin Sementara (JIT)*.
3. **Arsip Dokumen**: Pencarian, filter jenis (`Referensi`, `CV`, `PQ`, `Invoice`, `Umum`, `Milik Saya`), pratinjau PDF native dengan cache lokal, unduh & share (WhatsApp/Email), serta pengajuan permintaan akses.
4. **Pusat Approval (Inbox)**:
   - Approval Permintaan Akses Arsip (Author / `dev`).
   - Approval Admin Sementara / JIT dengan override durasi menit (`dev`).
   - Approval & Pengembalian Pinjaman Tenaga Ahli KSO (`admin` / `dev`).
5. **Direktori Read-Only**: Lookup cepat **Pegawai / Tenaga Ahli** (SKK, status, KSO) dan **Proyek** (kode, PIC, progres %, status).
6. **Profil & Monitoring Ringkas**: Edit nama lengkap, ganti password, kelola 2FA & Trusted Devices, ajukan JIT (`user`), tema Gelap/Terang, dan daftar **User Online** (`admin` / `dev`).

### Dikecualikan dari Versi Mobile
- Generator DOCX (`Dokumen`, `CV`, `Referensi`, `PQ`, `Invoice`), manajemen folder template, OCR (`tesseract.js`), ekstraksi batch SKK, dan parsing Excel Invoice.

### Fase 2 — Integrasi Lanjutan (Memerlukan Penyesuaian Minor Backend Web)
1. Pemisahan sesi `web` vs `mobile` (`client_type` di tabel `sessions`) agar login di HP tidak memutus sesi Web di kantor.
2. Push Notification (FCM / APNs) untuk event approval Arsip, JIT, dan KSO.
3. Halaman Log Aktivitas (setelah `GET /api/activity-logs` diaktifkan di backend Web).
4. Pagination server-side untuk `/api/archive`, `/api/employees`, dan `/api/projects`.

---

## 3. Struktur Navigasi & Arsitektur Informasi (UI Draft v1)

### 3.1 Global Top Bar
- **Kiri**: Pill *Company Switcher* (`NKP ▾` / `PHL ▾`) — otomatis menjadi badge statis bila akun hanya punya 1 perusahaan.
- **Kanan / Sub-bar**: Chip `Admin Sementara s/d HH:mm` bila elevasi JIT sedang aktif, serta banner koneksi **Offline** bila jaringan terputus.

### 3.2 Bottom Tab Bar (5 Tab — Usulan Awal)

| Tab | Label | Konten Utama | Adaptasi per Role |
|---|---|---|---|
| **1** | **Beranda** | Ringkasan harian, kartu **Perlu Tindakan**, arsip terbaru, pintasan cepat | `user`: status pengajuan saya · `admin`: pending Arsip & KSO · `dev`: pending Arsip, JIT, KSO + ringkasan User Online |
| **2** | **Arsip** | Search bar, filter chip jenis + "Milik Saya", daftar dokumen | Semua role (terisolasi perusahaan aktif) |
| **3** | **Approval** *(badge angka)* | Inbox permintaan terpusat | `user`: riwayat pengajuan saya · `admin`: Arsip + KSO · `dev`: Arsip + JIT + KSO |
| **4** | **Direktori** | Segmented tab **Pegawai / TA** & **Proyek** (read-only) | Semua role (terisolasi perusahaan aktif) |
| **5** | **Profil** | Info akun, password, 2FA & Trusted Devices, ajukan JIT, tema, Logout | `admin`/`dev` memiliki pintasan ke **User Online** |

### 3.3 Peta Alur Layar (Screen Map)

```mermaid
flowchart TD
    Splash["Splash & Cek Sesi / Biometrik"] --> AuthCheck{Sudah Login?}
    AuthCheck -- Tidak --> Login["Layar Login\n(Username & Password)"]
    Login --> Check2FA{Perlu 2FA?}
    Check2FA -- Ya --> OtpScreen["Verifikasi 2FA (6 Digit TOTP)\n+ Opsi Percayai Perangkat"]
    Check2FA -- Tidak --> MainTabs
    OtpScreen --> MainTabs

    subgraph MainTabs["Main Bottom Tabs"]
        T1["1. Beranda"]
        T2["2. Arsip"]
        T3["3. Approval (Inbox)"]
        T4["4. Direktori"]
        T5["5. Profil"]
    end

    T2 --> DocDetail["Detail Dokumen Arsip\n(Metadata + Status Akses)"]
    DocDetail --> PdfViewer["Native PDF Preview\n(Zoom, Cache Lokal, Share)"]
    DocDetail --> ReqSheet["Bottom Sheet: Ajukan Akses"]

    T3 --> ApprSheet["Bottom Sheet: Aksi Approval\n(ACC / Tolak / Override Durasi JIT)"]

    T4 --> EmpDetail["Detail Pegawai / TA\n(SKK, Status, Pinjaman KSO)"]
    T4 --> ProjDetail["Detail Proyek\n(PIC, Periode, Progres %)"]

    T5 --> Sec2FA["Kelola 2FA & Trusted Device"]
    T5 --> JitReq["Ajukan Admin Sementara (JIT)"]
    T5 --> OnlineUsers["Daftar User Online (Admin/DEV)"]
```

---

## 4. Pemetaan Layar UI → Endpoint Backend SiDANDI

| Layar / Aksi Mobile | Endpoint Backend SiDANDI Web |
|---|---|
| Login & 2FA | `POST /api/auth/login`, `POST /api/auth/logout` |
| Company Switcher & Role Efektif | `GET /api/companies/context` (+ header `X-Company-Id`) |
| Daftar & Detail Arsip | `GET /api/archive` |
| Preview PDF Native | `GET /api/archive/:id/preview` |
| Unduh & Share Dokumen | `GET /api/archive/:id/download` |
| Request & Approval Akses Arsip | `POST /api/archive/:id/request`, `PATCH /api/archive/requests/:requestId` |
| Daftar, Pengajuan, & Approval JIT | `GET /api/auth/elevations`, `POST /api/auth/elevations`, `PATCH /api/auth/elevations/:id` |
| Daftar & Approval Pinjaman KSO | `GET /api/employees/loans`, `PATCH /api/employees/loans/:id` |
| Direktori Pegawai / TA | `GET /api/employees` |
| Direktori Proyek | `GET /api/projects` |
| Profil, Password, 2FA, Trusted Device | `GET/PUT /api/profile`, `GET /api/profile/2fa`, `POST /api/profile/2fa/*`, `DELETE /api/profile/trusted-devices` |
| Monitoring User Online | `GET /api/users/online`, `POST /api/users/heartbeat` |

---

## 5. Pola Desain & UX Khusus Mobile

- **Bottom Sheet untuk Aksi Cepat**: Approval (ACC/Tolak/Override menit JIT) dan form Request Akses menggunakan bottom sheet agar navigasi tetap ringan.
- **Cache PDF Lokal**: Hasil `GET /api/archive/:id/preview` disimpan sementara di cache perangkat berdasarkan `document.id + updatedAt` untuk mengurangi beban antrean LibreOffice di server.
- **Penanganan State Kritis**:
  - **Offline Mode**: Banner status koneksi + tetap bisa membuka PDF yang sudah ter-cache.
  - **Session Replaced (`401`)**: Modal informatif jika sesi digantikan login dari perangkat lain (selama backend masih menerapkan *single active session* global).
- **Tema Visual**: Konsisten dengan SiDANDI Web (*Dark Mode* default + opsi *Light Mode*, warna badge status hijau/kuning/merah).

---

## 6. Keputusan Terbuka (Open Decisions)

- [ ] **Finalisasi Struktur Tab**: Pertahankan 5 tab (`Beranda`, `Arsip`, `Approval`, `Direktori`, `Profil`) atau sederhanakan menjadi 4 tab?
- [ ] **Pilihan Stack Mobile**: React Native (Expo + TypeScript) vs Flutter (Dart).
- [ ] **Visual Wireframe / Mockup**: Menentukan gaya visual detail tiap layar sebelum inisialisasi project.
- [ ] **Koordinasi Backend Web (Fase 2)**: Menjadwalkan penambahan `client_type` (`web`/`mobile`) di tabel `sessions` dan dukungan FCM push notification.
