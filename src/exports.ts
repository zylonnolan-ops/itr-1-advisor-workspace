import { jsPDF } from 'jspdf'
import { ASSESSMENT_YEAR, OFFICIAL_SCHEMA_VERSION, RULE_PACK_VERSION, TAX_YEAR, type SourceDocument, type TaxReturn, type ValidationIssue } from './domain'
import { calculateTax, formatInr, type TaxSummary } from './tax'
import { downloadFile } from './vault'

export function buildPreparationJson(returnRecord: TaxReturn, sources: SourceDocument[], issues: ValidationIssue[]) {
  const selected = returnRecord.data.selectedRegime ? calculateTax(returnRecord, returnRecord.data.selectedRegime) : null
  return {
    packageType: 'ITR-1 preparation data — not a portal-submittable JSON file',
    assessmentYear: ASSESSMENT_YEAR,
    previousYear: TAX_YEAR,
    rulePackVersion: RULE_PACK_VERSION,
    officialSchemaReference: {
      version: OFFICIAL_SCHEMA_VERSION,
      url: 'https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-06/ITR-1_2026_Main_V1.1.json',
      limitation: 'The official schema requires registered software identifiers (SWCreatedBy / JSONCreatedBy) and a digest. This application does not forge them. Final portal-valid JSON must be generated or validated by the official utility or approved ERI software.',
    },
    generatedAt: new Date().toISOString(),
    return: returnRecord.data,
    calculations: {
      oldRegime: calculateTax(returnRecord, 'old'),
      newRegime: calculateTax(returnRecord, 'new'),
      selectedRegime: selected,
    },
    sourceDocuments: sources.map(({ id, name, kind, addedAt, extractionStatus, pages }) => ({ id, name, kind, addedAt, extractionStatus, pages })),
    validation: issues,
  }
}

export function downloadPreparationJson(returnRecord: TaxReturn, sources: SourceDocument[], issues: ValidationIssue[]) {
  const json = buildPreparationJson(returnRecord, sources, issues)
  const safePan = returnRecord.data.pan || 'client'
  downloadFile(JSON.stringify(json, null, 2), `ITR1-${ASSESSMENT_YEAR}-${safePan}-preparation.json`, 'application/json')
}

function printLine(doc: jsPDF, text: string, y: number, emphasis = false) {
  doc.setFont('helvetica', emphasis ? 'bold' : 'normal')
  const lines = doc.splitTextToSize(text, 174)
  doc.text(lines, 18, y)
  return y + lines.length * 5.5
}

function amountRow(doc: jsPDF, label: string, value: number, y: number) {
  doc.setFont('helvetica', 'normal')
  doc.text(label, 18, y)
  doc.text(formatInr(value), 192, y, { align: 'right' })
  return y + 6
}

function addSummaryPage(doc: jsPDF, title: string, summary: TaxSummary) {
  doc.addPage()
  let y = 20
  doc.setFontSize(17)
  doc.setFont('helvetica', 'bold')
  doc.text(title, 18, y)
  doc.setFontSize(10)
  y += 12
  y = amountRow(doc, 'Income from salary / pension', summary.salaryIncome, y)
  y = amountRow(doc, 'Income from house property', summary.housePropertyIncome, y)
  y = amountRow(doc, 'Income from other sources', summary.otherIncome, y)
  y = amountRow(doc, 'Long-term gains u/s 112A', summary.ltcg112a, y)
  y = amountRow(doc, 'Gross total income', summary.grossTotalIncome, y)
  y = amountRow(doc, 'Eligible deductions', summary.deductions, y)
  y = amountRow(doc, 'Total income', summary.taxableIncome, y)
  y = amountRow(doc, 'Tax before rebate', summary.taxBeforeRebate, y)
  y = amountRow(doc, 'Rebate u/s 87A', -summary.rebate87A, y)
  y = amountRow(doc, 'Cess', summary.cess, y)
  y = amountRow(doc, 'Interest / fee after relief', summary.interestAndFees, y)
  y = amountRow(doc, 'Total liability', summary.totalPayable, y)
  y = amountRow(doc, 'Taxes paid', -summary.taxesPaid, y)
  doc.setFont('helvetica', 'bold')
  amountRow(doc, summary.balancePayable ? 'Balance payable' : 'Refund due', summary.balancePayable || summary.refundDue, y + 2)
}

export function downloadReviewPdf(returnRecord: TaxReturn, sources: SourceDocument[], issues: ValidationIssue[]) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const input = returnRecord.data
  let y = 20
  doc.setFontSize(18)
  doc.setFont('helvetica', 'bold')
  doc.text('ITR-1 Advisor — review report', 18, y)
  doc.setFontSize(10)
  y = printLine(doc, `Assessment year ${ASSESSMENT_YEAR} · Previous year ${TAX_YEAR} · Rule pack ${RULE_PACK_VERSION}`, y + 9)
  y = printLine(doc, `Taxpayer: ${[input.firstName, input.middleName, input.surname].filter(Boolean).join(' ') || 'Not entered'} · PAN: ${input.pan || 'Not entered'}`, y + 3, true)
  y = printLine(doc, `Return state: ${returnRecord.status.replaceAll('_', ' ')} · Selected regime: ${input.selectedRegime ? `${input.selectedRegime} regime` : 'Not selected'}`, y + 3)
  y = printLine(doc, 'This report is for review. It does not file or verify a return, and it must be checked against the official utility and current law before submission.', y + 7)
  y = printLine(doc, `Attached source records: ${sources.length ? sources.map((source) => source.name).join(', ') : 'None'}`, y + 4)
  const blockers = issues.filter((issue) => issue.severity === 'blocker')
  y = printLine(doc, blockers.length ? `Export blockers: ${blockers.map((issue) => issue.title).join('; ')}` : 'Export blockers: none recorded.', y + 5, true)
  addSummaryPage(doc, 'New regime estimate', calculateTax(returnRecord, 'new'))
  addSummaryPage(doc, 'Old regime estimate', calculateTax(returnRecord, 'old'))
  const blob = doc.output('blob')
  downloadFile(blob, `ITR1-${ASSESSMENT_YEAR}-${input.pan || 'client'}-review.pdf`, 'application/pdf')
}
