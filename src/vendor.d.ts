declare module 'pdfjs-dist' {
  export const GlobalWorkerOptions: { workerSrc: string }
  export function getDocument(source: unknown): { promise: Promise<{ numPages: number; getPage(page: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }> }> }
}

declare module 'pdfjs-dist/build/pdf.worker.min.mjs?url' {
  const workerUrl: string
  export default workerUrl
}

declare module 'jspdf' {
  export class jsPDF {
    constructor(options?: { unit?: string; format?: string })
    addPage(): void
    setFontSize(size: number): void
    setFont(name: string, style: string): void
    splitTextToSize(text: string, width: number): string[]
    text(text: string | string[], x: number, y: number, options?: { align?: string }): void
    output(type: 'blob'): Blob
  }
}
