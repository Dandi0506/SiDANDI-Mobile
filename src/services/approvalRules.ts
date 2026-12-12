// Pure KSO approval authorization helper aligned with backend POST/PATCH /api/employees/loans.
import type { CompanyMembership, KsoLoanItem } from '../api/types.ts'

export function canApproveKsoLoanRule(params: {
  loan: Pick<KsoLoanItem, 'ownerCompanyId' | 'requestedBy'>
  memberships: ReadonlyArray<Pick<CompanyMembership, 'companyId' | 'effectiveRole'>>
  currentUsername: string | null | undefined
}): boolean {
  const cleanUser = String(params.currentUsername || '').trim().toLowerCase()
  const cleanRequester = String(params.loan.requestedBy || '').trim().toLowerCase()
  if (cleanUser && cleanRequester && cleanUser === cleanRequester) {
    return false
  }
  const ownerCid = String(params.loan.ownerCompanyId || '').trim().toLowerCase()
  const ownerMem = params.memberships.find(
    (m) => String(m.companyId || '').trim().toLowerCase() === ownerCid
  )
  return ownerMem?.effectiveRole === 'admin' || ownerMem?.effectiveRole === 'dev'
}

export function canReturnKsoLoanRule(params: {
  loan: Pick<KsoLoanItem, 'ownerCompanyId' | 'borrowerCompanyId' | 'requestedBy'>
  memberships: ReadonlyArray<Pick<CompanyMembership, 'companyId' | 'effectiveRole'>>
  currentUsername: string | null | undefined
}): boolean {
  const ownerCid = String(params.loan.ownerCompanyId || '').trim().toLowerCase()
  const borrowerCid = String(params.loan.borrowerCompanyId || '').trim().toLowerCase()
  const isOwnerAdmin = params.memberships.some(
    (m) =>
      String(m.companyId || '').trim().toLowerCase() === ownerCid &&
      (m.effectiveRole === 'admin' || m.effectiveRole === 'dev')
  )
  if (isOwnerAdmin) return true
  const isBorrowerAdmin = params.memberships.some(
    (m) =>
      String(m.companyId || '').trim().toLowerCase() === borrowerCid &&
      (m.effectiveRole === 'admin' || m.effectiveRole === 'dev')
  )
  return isBorrowerAdmin
}
