export const ASSESSMENT_YEAR = '2026-27'
export const TAX_YEAR = '2025-26'
export const RULE_PACK_VERSION = 'AY2026-27.1.1'
export const OFFICIAL_SCHEMA_VERSION = 'ITR-1 Main v1.1 (30 Jun 2026)'

export type FilingStatus =
  | 'draft'
  | 'review_required'
  | 'ready_to_export'
  | 'exported'
  | 'submitted'
  | 'verification_pending'
  | 'verified'

export type TaxRegime = 'new' | 'old'
export type DocumentKind = 'form16' | 'ais' | 'tis' | 'form26as' | 'deduction_proof' | 'other'
export type PaymentKind = 'tds' | 'tcs' | 'advance_tax' | 'self_assessment'

export interface Client {
  id: string
  fullName: string
  pan: string
  email: string
  phone: string
  createdAt: string
  updatedAt: string
}

export interface HouseProperty {
  id: string
  occupancy: 'self_occupied' | 'let_out' | 'deemed_let_out'
  address: string
  ownershipPercent: number
  grossRent: number
  municipalTaxes: number
  interestOnBorrowedCapital: number
}

export interface TaxPayment {
  id: string
  kind: PaymentKind
  amount: number
  date: string
  bsrCode: string
  challanSerial: string
  deductor: string
  tan: string
}

export interface SourceDocument {
  id: string
  returnId: string
  name: string
  kind: DocumentKind
  mimeType: string
  size: number
  addedAt: string
  extractionStatus: 'pending' | 'complete' | 'needs_manual_review' | 'not_started'
  pages: number
}

export interface ExtractedField {
  id: string
  returnId: string
  documentId: string
  field: string
  label: string
  value: string
  page: number
  excerpt: string
  confidence: number
  confirmed: boolean
}

export interface EligibilityAnswers {
  residentialStatus: 'resident' | 'rnor' | 'non_resident'
  directorInCompany: boolean
  heldUnlistedShares: boolean
  foreignAssetsOrSigningAuthority: boolean
  foreignIncome: boolean
  businessOrProfessionalIncome: boolean
  shortTermCapitalGains: boolean
  specialRateIncome: boolean
  taxDeductedUnder194N: boolean
  deferredEsopTax: boolean
  lossesToCarryForward: boolean
  agriculturalIncome: number
}

export interface ReturnData {
  firstName: string
  middleName: string
  surname: string
  pan: string
  dob: string
  fatherName: string
  email: string
  phone: string
  employerCategory: 'private' | 'central_government' | 'state_government' | 'psu' | 'pensioner'
  addressLine: string
  locality: string
  city: string
  stateCode: string
  pinCode: string
  filingSection: '139(1)' | '139(4)' | '139(5)'
  originalAcknowledgement: string
  originalFilingDate: string
  returnDueDate: string
  placeOfVerification: string
  eligibility: EligibilityAnswers
  grossSalary: number
  exemptAllowances: number
  professionalTax: number
  familyPension: number
  savingsInterest: number
  depositInterest: number
  incomeTaxRefundInterest: number
  dividendIncome: number
  otherInterest: number
  ltcg112a: number
  properties: HouseProperty[]
  deductions: Record<string, number>
  payments: TaxPayment[]
  interest234A: number
  interest234B: number
  interest234C: number
  lateFee234F: number
  section89Relief: number
  selectedRegime: TaxRegime | null
  bankName: string
  bankAccountNumber: string
  ifsc: string
  bankAccountType: 'SB' | 'CA' | 'CC' | 'OD' | 'NRO' | 'OTH'
  acknowledgementNumber: string
  submittedOn: string
  verifiedOn: string
}

export interface TaxReturn {
  id: string
  clientId: string
  assessmentYear: typeof ASSESSMENT_YEAR
  status: FilingStatus
  data: ReturnData
  createdAt: string
  updatedAt: string
  lastExportedAt?: string
}

export interface Workspace {
  formatVersion: 1
  createdAt: string
  clients: Client[]
  returns: TaxReturn[]
  documents: SourceDocument[]
  extractedFields: ExtractedField[]
}

export interface ValidationIssue {
  id: string
  severity: 'blocker' | 'warning'
  title: string
  detail: string
  section: string
}

const now = () => new Date().toISOString()
export const newId = () => crypto.randomUUID()

export function createEmptyWorkspace(): Workspace {
  return { formatVersion: 1, createdAt: now(), clients: [], returns: [], documents: [], extractedFields: [] }
}

export function createEmptyReturn(client: Client): TaxReturn {
  const createdAt = now()
  return {
    id: newId(),
    clientId: client.id,
    assessmentYear: ASSESSMENT_YEAR,
    status: 'draft',
    createdAt,
    updatedAt: createdAt,
    data: {
      firstName: client.fullName.split(' ')[0] ?? '',
      middleName: '',
      surname: client.fullName.split(' ').slice(1).join(' '),
      pan: client.pan.toUpperCase(),
      dob: '',
      fatherName: '',
      email: client.email,
      phone: client.phone,
      employerCategory: 'private',
      addressLine: '', locality: '', city: '', stateCode: '27', pinCode: '',
      filingSection: '139(1)', originalAcknowledgement: '', originalFilingDate: '',
      returnDueDate: '2026-07-31', placeOfVerification: '',
      eligibility: {
        residentialStatus: 'resident', directorInCompany: false, heldUnlistedShares: false,
        foreignAssetsOrSigningAuthority: false, foreignIncome: false, businessOrProfessionalIncome: false,
        shortTermCapitalGains: false, specialRateIncome: false, taxDeductedUnder194N: false,
        deferredEsopTax: false, lossesToCarryForward: false, agriculturalIncome: 0,
      },
      grossSalary: 0, exemptAllowances: 0, professionalTax: 0, familyPension: 0,
      savingsInterest: 0, depositInterest: 0, incomeTaxRefundInterest: 0, dividendIncome: 0,
      otherInterest: 0, ltcg112a: 0, properties: [],
      deductions: {
        section80c: 0, section80ccd1b: 0, section80d: 0, section80e: 0,
        section80g: 0, section80tta: 0, section80ttb: 0, other: 0,
      },
      payments: [], interest234A: 0, interest234B: 0, interest234C: 0, lateFee234F: 0,
      section89Relief: 0, selectedRegime: null,
      bankName: '', bankAccountNumber: '', ifsc: '', bankAccountType: 'SB',
      acknowledgementNumber: '', submittedOn: '', verifiedOn: '',
    },
  }
}

export const statusLabel: Record<FilingStatus, string> = {
  draft: 'Draft', review_required: 'Review required', ready_to_export: 'Ready to export',
  exported: 'Exported', submitted: 'Submitted', verification_pending: 'Verification pending', verified: 'Verified',
}
