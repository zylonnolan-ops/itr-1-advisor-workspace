import { describe, expect, it } from 'vitest'
import { createEmptyReturn, type Client } from './domain'
import { calculateTax, getEligibilityReasons, validateReturn } from './tax'

const client: Client = {
  id: 'client-1', fullName: 'Asha Rao', pan: 'ABCDE1234F', email: 'asha@example.com', phone: '9876543210', createdAt: '', updatedAt: '',
}

function readyReturn() {
  const record = createEmptyReturn(client)
  record.data.dob = '1990-04-01'
  record.data.fatherName = 'Ravi Rao'
  record.data.addressLine = '14 Lake View'
  record.data.locality = 'Indiranagar'
  record.data.city = 'Bengaluru'
  record.data.pinCode = '560038'
  record.data.placeOfVerification = 'Bengaluru'
  record.data.bankName = 'Example Bank'
  record.data.bankAccountNumber = '1234567890'
  record.data.ifsc = 'EXMP0123456'
  return record
}

describe('AY 2026–27 tax calculation', () => {
  it('applies the new-regime ₹75,000 standard deduction and ₹60,000 87A rebate at ₹12 lakh taxable income', () => {
    const record = readyReturn()
    record.data.grossSalary = 1275000
    const result = calculateTax(record, 'new')
    expect(result.taxableIncome).toBe(1200000)
    expect(result.taxBeforeRebate).toBe(60000)
    expect(result.rebate87A).toBe(60000)
    expect(result.totalPayable).toBe(0)
  })

  it('uses the old-regime exemption and slab bands', () => {
    const record = readyReturn()
    record.data.grossSalary = 1000000
    const result = calculateTax(record, 'old')
    expect(result.taxableIncome).toBe(950000)
    expect(result.slabTax).toBe(102500)
    expect(result.cess).toBe(4100)
    expect(result.totalPayable).toBe(106600)
  })
})

describe('ITR-1 screening', () => {
  it('allows two properties and ₹1.25 lakh section 112A gain', () => {
    const record = readyReturn()
    record.data.ltcg112a = 125000
    record.data.properties = [
      { id: 'one', occupancy: 'self_occupied', address: '', ownershipPercent: 100, grossRent: 0, municipalTaxes: 0, interestOnBorrowedCapital: 0 },
      { id: 'two', occupancy: 'let_out', address: '', ownershipPercent: 100, grossRent: 0, municipalTaxes: 0, interestOnBorrowedCapital: 0 },
    ]
    expect(getEligibilityReasons(record.data)).toEqual([])
  })

  it('rejects a third property and gains above the limit', () => {
    const record = readyReturn()
    record.data.ltcg112a = 125001
    record.data.properties = Array.from({ length: 3 }, (_, index) => ({ id: String(index), occupancy: 'self_occupied' as const, address: '', ownershipPercent: 100, grossRent: 0, municipalTaxes: 0, interestOnBorrowedCapital: 0 }))
    const reasons = getEligibilityReasons(record.data)
    expect(reasons.some((reason) => reason.includes('maximum of two'))).toBe(true)
    expect(reasons.some((reason) => reason.includes('₹1.25 lakh'))).toBe(true)
  })
})

describe('return validation', () => {
  it('blocks export when an extracted field has not been confirmed', () => {
    const record = readyReturn()
    record.data.selectedRegime = 'new'
    const issues = validateReturn(record, [{ returnId: record.id, confirmed: false }])
    expect(issues.some((issue) => issue.title === 'Confirm extracted values' && issue.severity === 'blocker')).toBe(true)
  })
})
