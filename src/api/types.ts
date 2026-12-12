// Kontrak tipe data API MVP SiDANDI Mobile — diselaraskan 100% dengan preview-server.mjs SiDANDI Web.

export type UserRole = 'dev' | 'admin' | 'user'
export type SessionScope = 'full' | '2fa_setup_only'
export type CompanyId = 'nkp' | 'phl' | string
export type TotpPolicy = 'off' | 'new_device' | 'always'
export type EmployeeStatus = 'Aktif' | 'Cuti' | 'Nonaktif'
export type ProjectStatus = 'Berjalan' | 'Selesai' | 'Tertunda'
export type ApprovalStatus = 'pending' | 'approved' | 'rejected'

export interface HealthResponse {
  ok: boolean
  service?: string
  storage?: 'postgres' | 'file'
  templates?: 'r2' | 'local'
  ttd?: 'r2' | 'local'
  pdf?: 'libreoffice' | 'word' | 'none'
  boot?: 'starting' | 'failed'
  error?: string
}

export interface LoginRequest {
  username: string
  password: string
  clientType?: 'web' | 'mobile'
  totpCode?: string
  deviceToken?: string
  trustDevice?: boolean
}

export interface LoginSuccessResponse {
  ok: true
  token: string
  username: string
  role: UserRole
  namaLengkap: string
  requires2faSetup: boolean
  scope?: SessionScope
  deviceToken?: string
}

export interface LoginRequire2faResponse {
  ok: false
  require2fa: true
  allowTrustDevice: boolean
  trustDays: number
  message: string
}

export type LoginResponse = LoginSuccessResponse | LoginRequire2faResponse

export interface CompanyMembership {
  companyId: CompanyId
  code: string
  name: string
  baseRole: UserRole
  effectiveRole: UserRole
  elevatedUntil: string | null
}

export interface CompanyContextResponse {
  ok: true
  activeCompanyId: CompanyId
  activeCompanyCode: string
  activeCompanyName: string
  baseRole: UserRole
  effectiveRole: UserRole
  elevatedUntil: string | null
  memberships: CompanyMembership[]
}

export interface ArchiveIncomingRequest {
  id: string
  requesterUsername: string
  requesterName: string
  requesterRole: string
  note: string
  status: ApprovalStatus
  createdAt: string
  resolvedAt?: string | null
}

export interface ArchiveMyRequest {
  id: string
  status: ApprovalStatus
  note: string
  createdAt: string
  resolvedAt?: string | null
}

export interface ArchiveDocumentItem {
  id: string
  title: string
  docType: string
  fileName: string
  r2Key: string
  r2Path: string
  companyId?: string
  companyCode?: string
  companyName?: string
  authorUsername: string
  authorName: string
  authorRole: string
  fileSize: number
  createdAt: string
  updatedAt: string
  isAuthor: boolean
  canDownload: boolean
  myRequest: ArchiveMyRequest | null
  incomingRequests: ArchiveIncomingRequest[]
}

export interface ElevationItem {
  id: string
  username: string
  namaLengkap: string
  companyId: CompanyId
  companyCode: string
  companyName: string
  requestedMinutes: number
  approvedMinutes: number | null
  reason: string
  status: 'pending' | 'approved' | 'rejected' | 'revoked'
  isActiveNow: boolean
  elevatedUntil: string | null
  decidedBy: string | null
  createdAt: string
  resolvedAt: string | null
}

export interface KsoLoanItem {
  id: string
  employeeId: number
  employeeName: string
  employeeJabatan: string
  ownerCompanyId: CompanyId
  ownerCode: string
  ownerName: string
  borrowerCompanyId: CompanyId
  borrowerCode: string
  borrowerName: string
  projectName: string
  startDate: string
  endDate: string
  approvalMode: 'request' | 'direct'
  directNote: string
  status: 'pending' | 'approved' | 'rejected' | 'returned'
  requestedBy: string
  approvedBy: string | null
  createdAt: string
  resolvedAt: string | null
}

export interface BorrowableEmployeeItem {
  id: number
  nama: string
  jabatan: string
  ownerCompanyId: CompanyId
  ownerCode: string
  ownerName: string
  poolScope: string
}

export interface EmployeeActiveLoan {
  id: string
  ownerCompanyId: CompanyId
  ownerCode: string
  projectName: string
  approvalMode: 'request' | 'direct'
  directNote: string
}

export interface EmployeeItem {
  id: number
  kodeUnik?: string
  nama: string
  nip: string
  jabatan: string
  unit: string
  status: EmployeeStatus
  skk?: string
  homeCompanyId?: string | null
  poolScope?: string
  mobilizationStatus?: string
  activeLoan?: EmployeeActiveLoan | null
  placeholders?: Record<string, string>
}

export interface ProjectItem {
  id: number
  kode: string
  nama: string
  pic: string
  periode: string
  progres: number
  status: ProjectStatus
  companyId?: string
}

export interface OnlineUserItem {
  id: string
  username: string
  namaLengkap?: string
  role: UserRole | string
  online?: boolean
  ip?: string
  page: string
  loginAt: number | null
  lastSeen: number | null
}

export interface RegisteredAccountItem {
  username: string
  role: UserRole | string
  namaLengkap?: string
  createdAt?: string | null
}

export interface UserProfile {
  username: string
  role: UserRole
  namaLengkap: string
  createdAt: string | null
}

export interface TrustedDeviceItem {
  id: string
  deviceLabel: string
  expiresAt: string
  lastUsedAt: string
}

export interface User2faStatus {
  enabled: boolean
  enabledAt?: string | null
  rolePolicy: TotpPolicy
  trustDays: number
  trustedDevices: TrustedDeviceItem[]
}

export interface Setup2faResponse {
  ok: true
  secret: string
  otpauthUri: string
}
