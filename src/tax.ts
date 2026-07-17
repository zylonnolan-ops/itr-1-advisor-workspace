import type { EligibilityAnswers, TaxPayment, TaxRegime, TaxReturn, ValidationIssue } from './domain'

export interface TaxSummary {
  regime: TaxRegime
  salaryIncome: number
  housePropertyIncome: number
  otherIncome: number
  regularIncome: number
  ltcg112a: number
  grossTotalIncome: number
  deductions: number
  taxableIncome: number
  slabTax: number
  specialRateTax: number
  taxBeforeRebate: number
  rebate87A: number
  taxAfterRebate: number
  cess: number
  grossTaxLiability: number
  interestAndFees: number
  totalPayable: number
  taxesPaid: number
  balancePayable: number
  refundDue: number
}

const INR = 100000
const round = (amount: number) => Math.max(0, Math.round(amount))
const cap = (amount: number, maximum: number) => Math.min(Math.max(0, amount || 0), maximum)

function ageOn31March(dob: string) {
  if (!dob) return 0
  const born = new Date(`${dob}T00:00:00`)
  const cutOff = new Date('2026-03-31T00:00:00')
  let age = cutOff.getFullYear() - born.getFullYear()
  const month = cutOff.getMonth() - born.getMonth()
  if (month < 0 || (month === 0 && cutOff.getDate() < born.getDate())) age--
  return age
}

function progressiveTax(income: number, slabs: Array<[number, number]>) {
  let previous = 0
  let tax = 0
  for (const [limit, rate] of slabs) {
    const taxableAtRate = Math.max(0, Math.min(income, limit) - previous)
    tax += taxableAtRate * rate
    previous = limit
  }
  return round(tax)
}

function oldSlabTax(income: number, dob: string) {
  const age = ageOn31March(dob)
  const basicExemption = age >= 80 ? 500000 : age >= 60 ? 300000 : 250000
  if (income <= basicExemption) return 0
  if (basicExemption === 500000) return progressiveTax(income, [[500000, 0], [1000000, 0.2], [Number.MAX_SAFE_INTEGER, 0.3]])
  return progressiveTax(income, [[basicExemption, 0], [500000, 0.05], [1000000, 0.2], [Number.MAX_SAFE_INTEGER, 0.3]])
}

function newSlabTax(income: number) {
  return progressiveTax(income, [
    [400000, 0], [800000, 0.05], [1200000, 0.1], [1600000, 0.15],
    [2000000, 0.2], [2400000, 0.25], [Number.MAX_SAFE_INTEGER, 0.3],
  ])
}

function paymentsTotal(payments: TaxPayment[]) {
  return payments.reduce((total, payment) => total + Number(payment.amount || 0), 0)
}

function allowedDeductions(input: TaxReturn['data'], regime: TaxRegime) {
  if (regime === 'new') return 0
  const d = input.deductions
  const combined80c = cap((d.section80c || 0), 150000)
  return round(
    combined80c + cap(d.section80ccd1b || 0, 50000) + cap(d.section80d || 0, 100000) +
    Math.max(0, d.section80e || 0) + Math.max(0, d.section80g || 0) +
    cap(d.section80tta || 0, 10000) + cap(d.section80ttb || 0, 50000) + Math.max(0, d.other || 0),
  )
}

export function calculateTax(returnRecord: TaxReturn, regime: TaxRegime): TaxSummary {
  const input = returnRecord.data
  const salaryIncome = round(input.grossSalary - input.exemptAllowances - (regime === 'new' ? 75000 : 50000) - (regime === 'old' ? input.professionalTax : 0))
  const housePropertyIncome = round(input.properties.reduce((sum, property) => {
    const share = cap(property.ownershipPercent || 100, 100) / 100
    if (property.occupancy === 'self_occupied') {
      return sum - (regime === 'old' ? Math.min(property.interestOnBorrowedCapital, 200000) * share : 0)
    }
    const annualValue = Math.max(0, property.grossRent - property.municipalTaxes)
    return sum + (annualValue - annualValue * 0.3 - property.interestOnBorrowedCapital) * share
  }, 0))
  const familyPensionDeduction = Math.min(input.familyPension / 3, regime === 'new' ? 25000 : 15000)
  const otherIncome = round(input.savingsInterest + input.depositInterest + input.incomeTaxRefundInterest + input.dividendIncome + input.otherInterest + input.familyPension - familyPensionDeduction)
  const regularIncome = round(Math.max(0, salaryIncome + housePropertyIncome + otherIncome))
  const ltcg112a = round(input.ltcg112a)
  const grossTotalIncome = regularIncome + ltcg112a
  const deductions = allowedDeductions(input, regime)
  const taxableIncome = round(Math.max(0, grossTotalIncome - deductions))
  const taxableRegularIncome = Math.max(0, taxableIncome - ltcg112a)
  const slabTax = regime === 'new' ? newSlabTax(taxableRegularIncome) : oldSlabTax(taxableRegularIncome, input.dob)
  const specialRateTax = round(Math.max(0, ltcg112a - 125000) * 0.125)
  const taxBeforeRebate = slabTax + specialRateTax
  const rebateLimit = regime === 'new' ? 1200000 : 500000
  const maximumRebate = regime === 'new' ? 60000 : 12500
  let rebate87A = taxableIncome <= rebateLimit ? Math.min(slabTax, maximumRebate) : 0
  if (regime === 'new' && taxableIncome > rebateLimit) {
    const taxAfterStandardRebate = taxBeforeRebate - rebate87A
    const marginalRelief = Math.max(0, taxAfterStandardRebate - (taxableIncome - rebateLimit))
    rebate87A += marginalRelief
  }
  rebate87A = round(Math.min(rebate87A, taxBeforeRebate))
  const taxAfterRebate = round(taxBeforeRebate - rebate87A)
  const cess = round(taxAfterRebate * 0.04)
  const grossTaxLiability = taxAfterRebate + cess
  const interestAndFees = round(input.interest234A + input.interest234B + input.interest234C + input.lateFee234F - input.section89Relief)
  const totalPayable = Math.max(0, grossTaxLiability + interestAndFees)
  const taxesPaid = paymentsTotal(input.payments)
  return {
    regime, salaryIncome, housePropertyIncome, otherIncome, regularIncome, ltcg112a,
    grossTotalIncome, deductions, taxableIncome, slabTax, specialRateTax, taxBeforeRebate,
    rebate87A, taxAfterRebate, cess, grossTaxLiability, interestAndFees, totalPayable,
    taxesPaid, balancePayable: Math.max(0, totalPayable - taxesPaid), refundDue: Math.max(0, taxesPaid - totalPayable),
  }
}

export function getEligibilityReasons(input: TaxReturn['data']) {
  const e: EligibilityAnswers = input.eligibility
  const reasons: string[] = []
  if (e.residentialStatus !== 'resident') reasons.push('ITR-1 is limited to resident individuals (not RNOR/NRI).')
  if (e.directorInCompany) reasons.push('A company director cannot use ITR-1.')
  if (e.heldUnlistedShares) reasons.push('Holding unlisted equity shares excludes ITR-1.')
  if (e.foreignAssetsOrSigningAuthority || e.foreignIncome) reasons.push('Foreign assets, signing authority, or foreign income excludes ITR-1.')
  if (e.businessOrProfessionalIncome) reasons.push('Business or professional income requires a different return.')
  if (e.shortTermCapitalGains) reasons.push('Short-term capital gains are not supported by ITR-1.')
  if (e.specialRateIncome) reasons.push('Income taxable at special rates is not supported by ITR-1.')
  if (e.taxDeductedUnder194N) reasons.push('Tax deduction under section 194N excludes ITR-1.')
  if (e.deferredEsopTax) reasons.push('Deferred ESOP tax from an eligible start-up excludes ITR-1.')
  if (e.lossesToCarryForward) reasons.push('Brought-forward or carried-forward losses exclude ITR-1.')
  if (e.agriculturalIncome > 5000) reasons.push('Agricultural income above ₹5,000 excludes ITR-1.')
  if (input.properties.length > 2) reasons.push('ITR-1 supports a maximum of two house properties for AY 2026–27.')
  if (input.ltcg112a > 125000) reasons.push('Section 112A long-term capital gains above ₹1.25 lakh exclude ITR-1.')
  const total = calculateTax({ ...({ data: input } as TaxReturn), id: '', clientId: '', assessmentYear: '2026-27', status: 'draft', createdAt: '', updatedAt: '' }, 'new').grossTotalIncome
  if (total > 5000000) reasons.push('Total income above ₹50 lakh excludes ITR-1.')
  return reasons
}

export function validateReturn(returnRecord: TaxReturn, extractedFields: Array<{ returnId: string; confirmed: boolean }>): ValidationIssue[] {
  const input = returnRecord.data
  const issues: ValidationIssue[] = []
  const add = (severity: ValidationIssue['severity'], title: string, detail: string, section: string) => issues.push({ id: `${section}-${issues.length}`, severity, title, detail, section })
  const ineligible = getEligibilityReasons(input)
  ineligible.forEach((reason) => add('blocker', 'Not eligible for ITR-1', reason, 'Eligibility'))
  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(input.pan)) add('blocker', 'Enter a valid PAN', 'PAN must match the five letters, four digits, one letter format.', 'Client')
  if (!input.dob || !input.surname || !input.fatherName) add('blocker', 'Complete taxpayer identity', 'Date of birth, surname, and father’s name are required for the return package.', 'Client')
  if (!input.addressLine || !input.locality || !input.city || !/^[1-9][0-9]{5}$/.test(input.pinCode)) add('blocker', 'Complete taxpayer address', 'Address, locality, city, and a six-digit PIN are required.', 'Client')
  if (!/^\d{10}$/.test(input.phone) || !/^\S+@\S+\.\S+$/.test(input.email)) add('blocker', 'Complete contact details', 'A 10-digit mobile number and email address are required.', 'Client')
  if (!input.selectedRegime) add('blocker', 'Choose a tax regime', 'Compare old and new regimes, then select the regime used for the return.', 'Tax computation')
  if (!input.bankName || !input.bankAccountNumber || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(input.ifsc)) add('blocker', 'Add refund bank account', 'Bank name, account number, and a valid IFSC are required.', 'Refund')
  if (!input.placeOfVerification) add('blocker', 'Add verification place', 'The return verification declaration needs a place.', 'Filing')
  if (input.filingSection === '139(5)' && (!/^\d{15}$/.test(input.originalAcknowledgement) || !input.originalFilingDate)) add('blocker', 'Add original return details', 'A revised return needs its original acknowledgement number and filing date.', 'Filing')
  const pending = extractedFields.filter((field) => field.returnId === returnRecord.id && !field.confirmed)
  if (pending.length) add('blocker', 'Confirm extracted values', `${pending.length} source-derived value${pending.length === 1 ? '' : 's'} still need review.`, 'Documents')
  const summary = input.selectedRegime ? calculateTax(returnRecord, input.selectedRegime) : null
  if (summary?.balancePayable) add('warning', 'Self-assessment tax may be due', `The current estimate shows ₹${summary.balancePayable.toLocaleString('en-IN')} still payable. Add the challan after payment.`, 'Tax computation')
  if (!returnRecord.data.payments.some((payment) => payment.kind === 'tds')) add('warning', 'No TDS recorded', 'Reconcile Form 16/AIS/26AS before final submission.', 'Documents')
  return issues
}

export function formatInr(value: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0)
}
