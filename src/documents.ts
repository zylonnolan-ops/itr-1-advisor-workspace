import * as pdfjs from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { DocumentKind, ExtractedField } from './domain'

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker

export interface ExtractionCandidate {
  field: string
  label: string
  value: string
  page: number
  excerpt: string
  confidence: number
}

export interface DocumentExtraction {
  pages: number
  status: 'complete' | 'needs_manual_review'
  candidates: ExtractionCandidate[]
}

function amount(value: string) {
  const normalized = value.replace(/[,\s₹]/g, '')
  return Number(normalized).toFixed(0)
}

function findFirst(text: string, expression: RegExp) {
  const match = expression.exec(text)
  return match?.[1] ? amount(match[1]) : null
}

function candidate(field: string, label: string, value: string | null, page: number, excerpt: string, confidence: number): ExtractionCandidate[] {
  return value ? [{ field, label, value, page, excerpt: excerpt.slice(0, 180), confidence }] : []
}

function candidatesFromText(text: string, page: number, kind: DocumentKind) {
  const common = [
    ...candidate('grossSalary', 'Gross salary', findFirst(text, /(?:gross\s+salary|gross\s+total\s+income)[^0-9]{0,70}([0-9,]+(?:\.\d{1,2})?)/i), page, text, kind === 'form16' ? 0.83 : 0.55),
    ...candidate('tds', 'TDS credit', findFirst(text, /(?:total\s+tds|tax\s+deducted\s+at\s+source|total\s+tax\s+deducted)[^0-9]{0,70}([0-9,]+(?:\.\d{1,2})?)/i), page, text, kind === 'form16' || kind === 'form26as' ? 0.82 : 0.65),
    ...candidate('savingsInterest', 'Savings / deposit interest', findFirst(text, /(?:interest\s+(?:income|credited|from\s+(?:saving|deposit)))[^0-9]{0,70}([0-9,]+(?:\.\d{1,2})?)/i), page, text, kind === 'ais' || kind === 'tis' ? 0.72 : 0.52),
  ]
  return common
}

export async function extractPdf(file: File, kind: DocumentKind): Promise<DocumentExtraction> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return { pages: 0, status: 'needs_manual_review', candidates: [] }
  }
  const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const candidates: ExtractionCandidate[] = []
  let capturedText = false
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber)
    const content = await page.getTextContent()
    const text = content.items.map((item: unknown) => {
      if (typeof item === 'object' && item && 'str' in item && typeof item.str === 'string') return item.str
      return ''
    }).join(' ')
    if (text.trim()) {
      capturedText = true
      candidates.push(...candidatesFromText(text, pageNumber, kind))
    }
  }
  const unique = candidates.filter((item, index) => candidates.findIndex((other) => other.field === item.field && other.value === item.value) === index)
  return { pages: document.numPages, status: capturedText ? 'complete' : 'needs_manual_review', candidates: unique }
}

export function makeExtractedField(returnId: string, documentId: string, data: ExtractionCandidate): ExtractedField {
  return {
    id: crypto.randomUUID(), returnId, documentId, field: data.field, label: data.label,
    value: data.value, page: data.page, excerpt: data.excerpt, confidence: data.confidence, confirmed: false,
  }
}
