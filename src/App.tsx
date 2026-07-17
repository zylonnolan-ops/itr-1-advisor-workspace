import { useEffect, useMemo, useRef, useState } from 'react'
import './styles.css'
import {
  ASSESSMENT_YEAR, createEmptyReturn, createEmptyWorkspace, newId, statusLabel,
  type Client, type DocumentKind, type ExtractedField, type FilingStatus, type TaxPayment, type TaxReturn,
  type Workspace,
} from './domain'
import { extractPdf, makeExtractedField } from './documents'
import { downloadPreparationJson, downloadReviewPdf } from './exports'
import { calculateTax, formatInr, getEligibilityReasons, validateReturn } from './tax'
import {
  createVault, downloadEncryptedBackup, downloadFile, getStoredVault, readEncryptedAttachment,
  resetVaultOnThisDevice, restoreEncryptedBackup, saveEncryptedAttachment, saveVault, unlockVault,
  type EncryptedPayload,
} from './vault'

type Screen = 'overview' | 'taxpayer' | 'income' | 'documents' | 'review' | 'filing'
interface Session { key: CryptoKey; envelope: EncryptedPayload }

const screens: Array<{ id: Screen; label: string; number: string }> = [
  { id: 'overview', label: 'Overview', number: '01' }, { id: 'taxpayer', label: 'Taxpayer & eligibility', number: '02' },
  { id: 'income', label: 'Income & deductions', number: '03' }, { id: 'documents', label: 'Documents', number: '04' },
  { id: 'review', label: 'Review & export', number: '05' }, { id: 'filing', label: 'Filing follow-up', number: '06' },
]

const inputNumber = (value: string) => Number(value.replace(/,/g, '')) || 0
const today = () => new Date().toISOString().slice(0, 10)

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}

function MoneyInput({ label, value, onChange, hint }: { label: string; value: number; onChange: (value: number) => void; hint?: string }) {
  return <Field label={label} hint={hint}><div className="money"><span>₹</span><input inputMode="numeric" value={value || ''} placeholder="0" onChange={(event) => onChange(inputNumber(event.target.value))} /></div></Field>
}

function Toggle({ label, checked, onChange, detail }: { label: string; checked: boolean; onChange: (checked: boolean) => void; detail?: string }) {
  return <label className="toggle-row"><span><strong>{label}</strong>{detail && <small>{detail}</small>}</span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /></label>
}

function TaxCard({ label, selected, summary, onSelect }: { label: string; selected: boolean; summary: ReturnType<typeof calculateTax>; onSelect: () => void }) {
  return <button type="button" className={`tax-card ${selected ? 'selected' : ''}`} onClick={onSelect}>
    <span className="eyebrow">{label}</span>
    <strong>{summary.refundDue ? `${formatInr(summary.refundDue)} refund` : `${formatInr(summary.balancePayable)} payable`}</strong>
    <span>Total income {formatInr(summary.taxableIncome)} · Tax {formatInr(summary.totalPayable)}</span>
    <em>{selected ? 'Selected for this return' : 'Use this regime'}</em>
  </button>
}

function VaultGate({ onOpen }: { onOpen: (session: Session, workspace: Workspace) => void }) {
  const exists = Boolean(getStoredVault())
  const [passphrase, setPassphrase] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [resetConfirmation, setResetConfirmation] = useState('')
  const [showReset, setShowReset] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const open = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (passphrase.length < 12) return setError('Use at least 12 characters for the vault passphrase.')
    if (!exists && passphrase !== confirmation) return setError('The passphrases do not match.')
    try {
      setBusy(true)
      if (exists) {
        const result = await unlockVault(passphrase)
        onOpen({ key: result.key, envelope: result.envelope }, result.workspace)
      } else {
        const workspace = createEmptyWorkspace()
        const result = await createVault(passphrase, workspace)
        onOpen({ key: result.key, envelope: result.envelope }, workspace)
      }
    } catch {
      setError('The vault could not be opened. Check the passphrase and backup file.')
    } finally { setBusy(false) }
  }
  const restore = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try { await restoreEncryptedBackup(file); window.location.reload() } catch { setError('That backup file is invalid or unreadable.') }
  }
  const resetVault = async () => {
    setError('')
    if (resetConfirmation !== 'RESET') return setError('Type RESET to confirm starting over on this device.')
    setBusy(true)
    await resetVaultOnThisDevice()
    window.location.reload()
  }
  return <main className="gate-shell">
    <section className="gate-card">
      <div className="brand-mark">₹</div>
      <p className="eyebrow">AY 2026–27 · ITR-1 Advisor Workspace</p>
      <h1>{exists ? 'Unlock your local vault' : 'Create a private return vault'}</h1>
      <p className="gate-copy">Client data and source documents are encrypted on this device. No account, telemetry, or Income Tax portal credentials are used.</p>
      <form onSubmit={open}>
        <Field label="Vault passphrase" hint="This is not recoverable. Store it safely."><input type="password" autoFocus value={passphrase} onChange={(event) => setPassphrase(event.target.value)} /></Field>
        {!exists && <Field label="Confirm passphrase"><input type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></Field>}
        {error && <p className="form-error">{error}</p>}
        <button className="primary wide" disabled={busy}>{busy ? 'Working securely…' : exists ? 'Unlock workspace' : 'Create encrypted vault'}</button>
      </form>
      <label className="restore-link">Restore an encrypted backup<input type="file" accept="application/json,.json" onChange={restore} /></label>
      {exists && <div className="reset-vault">
        {!showReset ? <button type="button" className="text-button danger" onClick={() => setShowReset(true)}>Forgot passphrase?</button> : <>
          <strong>Start over on this device</strong>
          <p>Without the passphrase, the existing vault cannot be decrypted. Resetting deletes the encrypted vault and encrypted attachments stored in this browser profile.</p>
          <Field label="Type RESET to delete this local vault"><input value={resetConfirmation} onChange={(event) => setResetConfirmation(event.target.value)} /></Field>
          <div className="reset-actions">
            <button type="button" className="secondary" onClick={() => { setShowReset(false); setResetConfirmation(''); setError('') }}>Cancel</button>
            <button type="button" className="danger-button" disabled={busy || resetConfirmation !== 'RESET'} onClick={resetVault}>Delete vault and start fresh</button>
          </div>
        </>}
      </div>}
    </section>
  </main>
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [selectedReturnId, setSelectedReturnId] = useState<string | null>(null)
  const [screen, setScreen] = useState<Screen>('overview')
  const [showClientForm, setShowClientForm] = useState(false)
  const [clientDraft, setClientDraft] = useState({ fullName: '', pan: '', email: '', phone: '' })
  const [toast, setToast] = useState('')
  const lastActivity = useRef(Date.now())

  const selectedReturn = useMemo(() => workspace?.returns.find((record) => record.id === selectedReturnId) ?? null, [workspace, selectedReturnId])
  const selectedClient = useMemo(() => selectedReturn ? workspace?.clients.find((client) => client.id === selectedReturn.clientId) ?? null : null, [workspace, selectedReturn])
  const extractedFields = workspace?.extractedFields ?? []
  const documents = selectedReturn ? (workspace?.documents.filter((document) => document.returnId === selectedReturn.id) ?? []) : []

  useEffect(() => {
    if (!session || !workspace) return
    const timeout = window.setTimeout(async () => {
      const envelope = await saveVault(workspace, session.key, session.envelope.salt)
      setSession((current) => current ? { ...current, envelope } : null)
    }, 450)
    return () => window.clearTimeout(timeout)
  }, [workspace, session?.key, session?.envelope.salt])

  useEffect(() => {
    if (!session) return
    const activity = () => { lastActivity.current = Date.now() }
    window.addEventListener('pointerdown', activity)
    window.addEventListener('keydown', activity)
    const timer = window.setInterval(() => {
      if (Date.now() - lastActivity.current > 15 * 60 * 1000) {
        setSession(null); setWorkspace(null); setSelectedReturnId(null); setToast('Vault locked after 15 minutes of inactivity.')
      }
    }, 30000)
    return () => { window.removeEventListener('pointerdown', activity); window.removeEventListener('keydown', activity); window.clearInterval(timer) }
  }, [session])

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3500) }
  const updateWorkspace = (fn: (current: Workspace) => Workspace) => setWorkspace((current) => current ? fn(current) : current)
  const updateReturn = (fn: (record: TaxReturn) => TaxReturn) => updateWorkspace((current) => ({
    ...current, returns: current.returns.map((record) => record.id === selectedReturnId ? { ...fn(record), updatedAt: new Date().toISOString() } : record),
  }))
  const updateData = (patch: Partial<TaxReturn['data']>) => updateReturn((record) => ({ ...record, data: { ...record.data, ...patch } }))
  const lockVault = () => { setSession(null); setWorkspace(null); setSelectedReturnId(null) }

  const createClient = (event: React.FormEvent) => {
    event.preventDefault()
    if (!workspace || !clientDraft.fullName.trim()) return
    const stamp = new Date().toISOString()
    const client: Client = { id: newId(), fullName: clientDraft.fullName.trim(), pan: clientDraft.pan.toUpperCase(), email: clientDraft.email, phone: clientDraft.phone, createdAt: stamp, updatedAt: stamp }
    const record = createEmptyReturn(client)
    setWorkspace({ ...workspace, clients: [...workspace.clients, client], returns: [...workspace.returns, record] })
    setSelectedReturnId(record.id); setScreen('overview'); setShowClientForm(false); setClientDraft({ fullName: '', pan: '', email: '', phone: '' })
  }

  const addProperty = () => updateData({ properties: [...(selectedReturn?.data.properties ?? []), { id: newId(), occupancy: 'self_occupied', address: '', ownershipPercent: 100, grossRent: 0, municipalTaxes: 0, interestOnBorrowedCapital: 0 }] })
  const updateProperty = (id: string, patch: Record<string, string | number>) => updateData({ properties: (selectedReturn?.data.properties ?? []).map((property) => property.id === id ? { ...property, ...patch } : property) })
  const removeProperty = (id: string) => updateData({ properties: (selectedReturn?.data.properties ?? []).filter((property) => property.id !== id) })
  const addPayment = () => updateData({ payments: [...(selectedReturn?.data.payments ?? []), { id: newId(), kind: 'tds', amount: 0, date: '', bsrCode: '', challanSerial: '', deductor: '', tan: '' }] })
  const updatePayment = (id: string, patch: Partial<TaxPayment>) => updateData({ payments: (selectedReturn?.data.payments ?? []).map((payment) => payment.id === id ? { ...payment, ...patch } : payment) })
  const removePayment = (id: string) => updateData({ payments: (selectedReturn?.data.payments ?? []).filter((payment) => payment.id !== id) })

  const uploadDocument = async (event: React.ChangeEvent<HTMLInputElement>, kind: DocumentKind) => {
    const file = event.target.files?.[0]
    if (!file || !selectedReturn || !session) return
    const documentId = newId()
    try {
      await saveEncryptedAttachment(documentId, file, session.key)
      const extraction = await extractPdf(file, kind).catch(() => ({ pages: 0, status: 'needs_manual_review' as const, candidates: [] }))
      const document = { id: documentId, returnId: selectedReturn.id, name: file.name, kind, mimeType: file.type || 'application/octet-stream', size: file.size, addedAt: new Date().toISOString(), extractionStatus: extraction.status, pages: extraction.pages }
      const fields = extraction.candidates.map((candidate) => makeExtractedField(selectedReturn.id, documentId, candidate))
      updateWorkspace((current) => ({ ...current, documents: [...current.documents, document], extractedFields: [...current.extractedFields, ...fields] }))
      notify(fields.length ? `${fields.length} values are ready for review.` : 'Document encrypted. No reliable text values were found; review it manually.')
    } catch { notify('The document could not be stored or read locally.') }
    event.target.value = ''
  }

  const applyExtractedField = (field: ExtractedField) => {
    const value = inputNumber(field.value)
    if (field.field === 'tds') {
      const existing = selectedReturn?.data.payments.find((payment) => payment.kind === 'tds')
      if (existing) updatePayment(existing.id, { amount: value })
      else updateData({ payments: [...(selectedReturn?.data.payments ?? []), { id: newId(), kind: 'tds', amount: value, date: '', bsrCode: '', challanSerial: '', deductor: 'Imported document', tan: '' }] })
    } else if (field.field === 'grossSalary' || field.field === 'savingsInterest') updateData({ [field.field]: value } as Partial<TaxReturn['data']>)
    updateWorkspace((current) => ({ ...current, extractedFields: current.extractedFields.map((item) => item.id === field.id ? { ...item, confirmed: true } : item) }))
    notify(`${field.label} applied and confirmed.`)
  }

  const openDocument = async (documentId: string) => {
    if (!session) return
    const blob = await readEncryptedAttachment(documentId, session.key)
    if (!blob) return notify('The encrypted document is unavailable in this vault.')
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank', 'noopener,noreferrer')
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  const setStatus = (status: FilingStatus) => updateReturn((record) => ({ ...record, status }))
  const startReviewExport = () => {
    if (!selectedReturn) return
    const issues = validateReturn(selectedReturn, extractedFields)
    if (issues.some((issue) => issue.severity === 'blocker')) return notify('Resolve all export blockers before generating a preparation package.')
    const selectedDocuments = workspace?.documents.filter((document) => document.returnId === selectedReturn.id) ?? []
    downloadPreparationJson(selectedReturn, selectedDocuments, issues)
    setStatus('exported'); notify('Preparation JSON downloaded. Validate and produce submission JSON using the official utility.')
  }

  if (!session || !workspace) return <VaultGate onOpen={(newSession, newWorkspace) => { setSession(newSession); setWorkspace(newWorkspace); setSelectedReturnId(newWorkspace.returns[0]?.id ?? null); lastActivity.current = Date.now() }} />

  const issues = selectedReturn ? validateReturn(selectedReturn, extractedFields) : []
  const blockers = issues.filter((issue) => issue.severity === 'blocker')
  const oldSummary = selectedReturn ? calculateTax(selectedReturn, 'old') : null
  const newSummary = selectedReturn ? calculateTax(selectedReturn, 'new') : null
  const eligibility = selectedReturn ? getEligibilityReasons(selectedReturn.data) : []
  const documentsForReturn = workspace.documents.filter((document) => document.returnId === selectedReturnId)

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">₹</span><span>ITR<span>1</span><small>Advisor workspace</small></span></div>
      <button className="add-client" onClick={() => setShowClientForm(true)}>+ New client return</button>
      <div className="client-list"><p className="sidebar-caption">AY {ASSESSMENT_YEAR} returns</p>
        {workspace.returns.map((record) => {
          const client = workspace.clients.find((item) => item.id === record.clientId)
          return <button key={record.id} className={`client-item ${record.id === selectedReturnId ? 'active' : ''}`} onClick={() => { setSelectedReturnId(record.id); setScreen('overview') }}>
            <span>{client?.fullName || 'Unnamed client'}</span><small>{client?.pan || 'PAN pending'} · {statusLabel[record.status]}</small>
          </button>
        })}
      </div>
      <div className="sidebar-footer"><button onClick={() => downloadEncryptedBackup().then(() => notify('Encrypted backup downloaded.')).catch(() => notify('Backup could not be created.'))}>Download encrypted backup</button><button onClick={lockVault}>Lock vault</button></div>
    </aside>
    <main className="workspace">
      <header className="topbar"><div><p className="eyebrow">Local, encrypted · no portal access</p><h1>{selectedClient?.fullName || 'Advisor dashboard'}</h1></div><div className="security-pill">Vault unlocked · auto-locks in 15 min</div></header>
      {!selectedReturn ? <section className="empty-state"><div className="brand-mark">+</div><h2>Create your first client return</h2><p>Each client is stored as a separate ITR-1 preparation record in this encrypted vault.</p><button className="primary" onClick={() => setShowClientForm(true)}>Add client return</button></section> : <>
        <nav className="progress-nav">{screens.map((item) => <button key={item.id} className={screen === item.id ? 'active' : ''} onClick={() => setScreen(item.id)}><span>{item.number}</span>{item.label}</button>)}</nav>
        {screen === 'overview' && <section className="page-section">
          <div className="page-heading"><div><p className="eyebrow">Return health</p><h2>Preparation at a glance</h2></div><span className={`status status-${selectedReturn.status}`}>{statusLabel[selectedReturn.status]}</span></div>
          <div className="metric-grid"><article><span>Required review</span><strong>{blockers.length}</strong><small>export blocker{blockers.length === 1 ? '' : 's'}</small></article><article><span>Source documents</span><strong>{documentsForReturn.length}</strong><small>encrypted at rest</small></article><article><span>ITR-1 eligibility</span><strong>{eligibility.length ? 'Review' : 'Eligible'}</strong><small>{eligibility.length ? 'conditions not met' : 'current answers pass'}</small></article></div>
          <div className="two-col"><section className="panel"><p className="eyebrow">Tax comparison</p><h3>Choose after reviewing all inputs</h3><div className="tax-grid"><TaxCard label="New regime (default)" selected={selectedReturn.data.selectedRegime === 'new'} summary={newSummary!} onSelect={() => updateData({ selectedRegime: 'new' })} /><TaxCard label="Old regime" selected={selectedReturn.data.selectedRegime === 'old'} summary={oldSummary!} onSelect={() => updateData({ selectedRegime: 'old' })} /></div></section>
          <section className="panel"><p className="eyebrow">Next best step</p><h3>{blockers.length ? 'Resolve required items' : 'Ready for final review'}</h3>{blockers.slice(0, 3).map((issue) => <div className="issue compact" key={issue.id}><strong>{issue.title}</strong><span>{issue.detail}</span></div>)}{!blockers.length && <p className="success-copy">The preparation record has no blocking checks. Review the PDF, then validate the generated data in the official utility.</p>}<button className="secondary" onClick={() => setScreen(blockers.length ? 'taxpayer' : 'review')}>{blockers.length ? 'Open preparation' : 'Open review'}</button></section></div>
        </section>}
        {screen === 'taxpayer' && <section className="page-section"><div className="page-heading"><div><p className="eyebrow">Identity and screening</p><h2>Taxpayer & ITR-1 eligibility</h2></div></div><div className="form-card"><h3>Taxpayer details</h3><div className="form-grid"><Field label="First name"><input value={selectedReturn.data.firstName} onChange={(e) => updateData({ firstName: e.target.value })} /></Field><Field label="Middle name"><input value={selectedReturn.data.middleName} onChange={(e) => updateData({ middleName: e.target.value })} /></Field><Field label="Surname"><input value={selectedReturn.data.surname} onChange={(e) => updateData({ surname: e.target.value })} /></Field><Field label="PAN"><input className="uppercase" value={selectedReturn.data.pan} onChange={(e) => updateData({ pan: e.target.value.toUpperCase() })} /></Field><Field label="Date of birth"><input type="date" value={selectedReturn.data.dob} onChange={(e) => updateData({ dob: e.target.value })} /></Field><Field label="Father’s name"><input value={selectedReturn.data.fatherName} onChange={(e) => updateData({ fatherName: e.target.value })} /></Field><Field label="Mobile number"><input inputMode="numeric" value={selectedReturn.data.phone} onChange={(e) => updateData({ phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} /></Field><Field label="Email address"><input type="email" value={selectedReturn.data.email} onChange={(e) => updateData({ email: e.target.value })} /></Field></div></div>
          <div className="form-card"><h3>Address & filing</h3><div className="form-grid"><Field label="Residence / building"><input value={selectedReturn.data.addressLine} onChange={(e) => updateData({ addressLine: e.target.value })} /></Field><Field label="Locality"><input value={selectedReturn.data.locality} onChange={(e) => updateData({ locality: e.target.value })} /></Field><Field label="City / district"><input value={selectedReturn.data.city} onChange={(e) => updateData({ city: e.target.value })} /></Field><Field label="State code" hint="Official ITR state code"><input value={selectedReturn.data.stateCode} onChange={(e) => updateData({ stateCode: e.target.value.slice(0, 2) })} /></Field><Field label="PIN code"><input inputMode="numeric" value={selectedReturn.data.pinCode} onChange={(e) => updateData({ pinCode: e.target.value.replace(/\D/g, '').slice(0, 6) })} /></Field><Field label="Filing section"><select value={selectedReturn.data.filingSection} onChange={(e) => updateData({ filingSection: e.target.value as TaxReturn['data']['filingSection'] })}><option value="139(1)">139(1) — on/before due date</option><option value="139(4)">139(4) — belated</option><option value="139(5)">139(5) — revised</option></select></Field>{selectedReturn.data.filingSection === '139(5)' && <><Field label="Original acknowledgement"><input value={selectedReturn.data.originalAcknowledgement} onChange={(e) => updateData({ originalAcknowledgement: e.target.value })} /></Field><Field label="Original filing date"><input type="date" value={selectedReturn.data.originalFilingDate} onChange={(e) => updateData({ originalFilingDate: e.target.value })} /></Field></>}<Field label="Place of verification"><input value={selectedReturn.data.placeOfVerification} onChange={(e) => updateData({ placeOfVerification: e.target.value })} /></Field></div></div>
          <div className="form-card"><h3>Eligibility questionnaire</h3><div className="eligibility"><Field label="Residential status"><select value={selectedReturn.data.eligibility.residentialStatus} onChange={(e) => updateData({ eligibility: { ...selectedReturn.data.eligibility, residentialStatus: e.target.value as TaxReturn['data']['eligibility']['residentialStatus'] } })}><option value="resident">Resident</option><option value="rnor">Resident not ordinarily resident</option><option value="non_resident">Non-resident</option></select></Field><MoneyInput label="Agricultural income" value={selectedReturn.data.eligibility.agriculturalIncome} onChange={(value) => updateData({ eligibility: { ...selectedReturn.data.eligibility, agriculturalIncome: value } })} /><Toggle label="Director in a company" checked={selectedReturn.data.eligibility.directorInCompany} onChange={(value) => updateData({ eligibility: { ...selectedReturn.data.eligibility, directorInCompany: value } })} /><Toggle label="Held unlisted equity shares" checked={selectedReturn.data.eligibility.heldUnlistedShares} onChange={(value) => updateData({ eligibility: { ...selectedReturn.data.eligibility, heldUnlistedShares: value } })} /><Toggle label="Foreign assets / signing authority" checked={selectedReturn.data.eligibility.foreignAssetsOrSigningAuthority} onChange={(value) => updateData({ eligibility: { ...selectedReturn.data.eligibility, foreignAssetsOrSigningAuthority: value } })} /><Toggle label="Foreign-source income" checked={selectedReturn.data.eligibility.foreignIncome} onChange={(value) => updateData({ eligibility: { ...selectedReturn.data.eligibility, foreignIncome: value } })} /><Toggle label="Business / professional income" checked={selectedReturn.data.eligibility.businessOrProfessionalIncome} onChange={(value) => updateData({ eligibility: { ...selectedReturn.data.eligibility, businessOrProfessionalIncome: value } })} /><Toggle label="Short-term capital gains" checked={selectedReturn.data.eligibility.shortTermCapitalGains} onChange={(value) => updateData({ eligibility: { ...selectedReturn.data.eligibility, shortTermCapitalGains: value } })} /><Toggle label="Special-rate income, lottery, racehorse, etc." checked={selectedReturn.data.eligibility.specialRateIncome} onChange={(value) => updateData({ eligibility: { ...selectedReturn.data.eligibility, specialRateIncome: value } })} /><Toggle label="Tax deducted under section 194N" checked={selectedReturn.data.eligibility.taxDeductedUnder194N} onChange={(value) => updateData({ eligibility: { ...selectedReturn.data.eligibility, taxDeductedUnder194N: value } })} /><Toggle label="Deferred ESOP tax" checked={selectedReturn.data.eligibility.deferredEsopTax} onChange={(value) => updateData({ eligibility: { ...selectedReturn.data.eligibility, deferredEsopTax: value } })} /><Toggle label="Losses to carry forward" checked={selectedReturn.data.eligibility.lossesToCarryForward} onChange={(value) => updateData({ eligibility: { ...selectedReturn.data.eligibility, lossesToCarryForward: value } })} /></div>{eligibility.length > 0 && <div className="eligibility-fail"><strong>This client should not use ITR-1</strong>{eligibility.map((reason) => <p key={reason}>{reason}</p>)}</div>}</div></section>}
        {screen === 'income' && <section className="page-section"><div className="page-heading"><div><p className="eyebrow">Tax inputs</p><h2>Income, property, deductions & credits</h2></div></div><div className="form-card"><h3>Salary / pension and other income</h3><div className="form-grid money-grid"><MoneyInput label="Gross salary / pension" value={selectedReturn.data.grossSalary} onChange={(value) => updateData({ grossSalary: value })} /><MoneyInput label="Exempt allowances" value={selectedReturn.data.exemptAllowances} onChange={(value) => updateData({ exemptAllowances: value })} /><MoneyInput label="Professional tax (old regime)" value={selectedReturn.data.professionalTax} onChange={(value) => updateData({ professionalTax: value })} /><MoneyInput label="Savings interest" value={selectedReturn.data.savingsInterest} onChange={(value) => updateData({ savingsInterest: value })} /><MoneyInput label="Deposit interest" value={selectedReturn.data.depositInterest} onChange={(value) => updateData({ depositInterest: value })} /><MoneyInput label="Dividend income" value={selectedReturn.data.dividendIncome} onChange={(value) => updateData({ dividendIncome: value })} /><MoneyInput label="Family pension" value={selectedReturn.data.familyPension} onChange={(value) => updateData({ familyPension: value })} /><MoneyInput label="Other taxable interest" value={selectedReturn.data.otherInterest} onChange={(value) => updateData({ otherInterest: value })} /><MoneyInput label="LTCG u/s 112A" value={selectedReturn.data.ltcg112a} onChange={(value) => updateData({ ltcg112a: value })} hint="Maximum ₹1.25 lakh for ITR-1" /></div></div>
          <div className="form-card"><div className="card-title"><div><h3>House property</h3><p>AY 2026–27 allows up to two properties in ITR-1.</p></div><button className="secondary" disabled={selectedReturn.data.properties.length >= 2} onClick={addProperty}>+ Add property</button></div>{selectedReturn.data.properties.map((property, index) => <div className="inline-form" key={property.id}><strong>Property {index + 1}</strong><Field label="Occupancy"><select value={property.occupancy} onChange={(e) => updateProperty(property.id, { occupancy: e.target.value })}><option value="self_occupied">Self occupied</option><option value="let_out">Let out</option><option value="deemed_let_out">Deemed let out</option></select></Field><Field label="Address"><input value={property.address} onChange={(e) => updateProperty(property.id, { address: e.target.value })} /></Field><MoneyInput label="Gross rent" value={property.grossRent} onChange={(value) => updateProperty(property.id, { grossRent: value })} /><MoneyInput label="Municipal taxes" value={property.municipalTaxes} onChange={(value) => updateProperty(property.id, { municipalTaxes: value })} /><MoneyInput label="Interest on borrowed capital" value={property.interestOnBorrowedCapital} onChange={(value) => updateProperty(property.id, { interestOnBorrowedCapital: value })} /><Field label="Ownership %"><input inputMode="decimal" value={property.ownershipPercent} onChange={(e) => updateProperty(property.id, { ownershipPercent: Number(e.target.value) || 0 })} /></Field><button className="text-button danger" onClick={() => removeProperty(property.id)}>Remove</button></div>)}</div>
          <div className="form-card"><h3>Old-regime deductions</h3><p className="section-help">The old-regime estimate caps common sections. Check deduction eligibility and supporting schedules in the official utility.</p><div className="form-grid money-grid"><MoneyInput label="Section 80C" value={selectedReturn.data.deductions.section80c} onChange={(value) => updateData({ deductions: { ...selectedReturn.data.deductions, section80c: value } })} hint="Cap applied: ₹1.5 lakh" /><MoneyInput label="Section 80CCD(1B)" value={selectedReturn.data.deductions.section80ccd1b} onChange={(value) => updateData({ deductions: { ...selectedReturn.data.deductions, section80ccd1b: value } })} hint="Cap applied: ₹50,000" /><MoneyInput label="Section 80D" value={selectedReturn.data.deductions.section80d} onChange={(value) => updateData({ deductions: { ...selectedReturn.data.deductions, section80d: value } })} /><MoneyInput label="Section 80E" value={selectedReturn.data.deductions.section80e} onChange={(value) => updateData({ deductions: { ...selectedReturn.data.deductions, section80e: value } })} /><MoneyInput label="Section 80G" value={selectedReturn.data.deductions.section80g} onChange={(value) => updateData({ deductions: { ...selectedReturn.data.deductions, section80g: value } })} /><MoneyInput label="Section 80TTA" value={selectedReturn.data.deductions.section80tta} onChange={(value) => updateData({ deductions: { ...selectedReturn.data.deductions, section80tta: value } })} /><MoneyInput label="Section 80TTB" value={selectedReturn.data.deductions.section80ttb} onChange={(value) => updateData({ deductions: { ...selectedReturn.data.deductions, section80ttb: value } })} /><MoneyInput label="Other eligible deduction" value={selectedReturn.data.deductions.other} onChange={(value) => updateData({ deductions: { ...selectedReturn.data.deductions, other: value } })} /></div></div>
          <div className="form-card"><div className="card-title"><div><h3>Tax credits and payments</h3><p>Record TDS, TCS, advance tax, and self-assessment tax separately.</p></div><button className="secondary" onClick={addPayment}>+ Add credit</button></div>{selectedReturn.data.payments.map((payment) => <div className="inline-form payment" key={payment.id}><Field label="Type"><select value={payment.kind} onChange={(e) => updatePayment(payment.id, { kind: e.target.value as TaxPayment['kind'] })}><option value="tds">TDS</option><option value="tcs">TCS</option><option value="advance_tax">Advance tax</option><option value="self_assessment">Self-assessment tax</option></select></Field><MoneyInput label="Amount" value={payment.amount} onChange={(value) => updatePayment(payment.id, { amount: value })} /><Field label="Date"><input type="date" value={payment.date} onChange={(e) => updatePayment(payment.id, { date: e.target.value })} /></Field><Field label="Deductor / bank"><input value={payment.deductor} onChange={(e) => updatePayment(payment.id, { deductor: e.target.value })} /></Field><Field label="TAN / BSR"><input value={payment.kind === 'tds' ? payment.tan : payment.bsrCode} onChange={(e) => updatePayment(payment.id, payment.kind === 'tds' ? { tan: e.target.value.toUpperCase() } : { bsrCode: e.target.value.toUpperCase() })} /></Field><Field label="Challan serial"><input value={payment.challanSerial} onChange={(e) => updatePayment(payment.id, { challanSerial: e.target.value })} /></Field><button className="text-button danger" onClick={() => removePayment(payment.id)}>Remove</button></div>)}<div className="interest-row"><MoneyInput label="Interest 234A" value={selectedReturn.data.interest234A} onChange={(value) => updateData({ interest234A: value })} /><MoneyInput label="Interest 234B" value={selectedReturn.data.interest234B} onChange={(value) => updateData({ interest234B: value })} /><MoneyInput label="Interest 234C" value={selectedReturn.data.interest234C} onChange={(value) => updateData({ interest234C: value })} /><MoneyInput label="Late fee 234F" value={selectedReturn.data.lateFee234F} onChange={(value) => updateData({ lateFee234F: value })} /><MoneyInput label="Relief u/s 89" value={selectedReturn.data.section89Relief} onChange={(value) => updateData({ section89Relief: value })} /></div></div></section>}
        {screen === 'documents' && <section className="page-section"><div className="page-heading"><div><p className="eyebrow">Encrypted source records</p><h2>Documents & extracted values</h2></div><span className="security-pill">Processed only on this device</span></div><div className="upload-grid">{([['form16', 'Form 16'], ['ais', 'AIS / TIS'], ['form26as', 'Form 26AS'], ['deduction_proof', 'Deduction proof'], ['other', 'Other document']] as Array<[DocumentKind, string]>).map(([kind, label]) => <label className="upload-card" key={kind}><span>+</span><strong>{label}</strong><small>Encrypt, attach, and review</small><input type="file" accept="application/pdf,.pdf" onChange={(event) => uploadDocument(event, kind)} /></label>)}</div><div className="panel"><h3>Attached documents</h3>{documents.length === 0 ? <p className="section-help">Add Form 16, AIS/TIS, Form 26AS, or supporting proofs. Machine-readable PDFs are parsed locally; scanned pages are retained for manual review.</p> : <div className="document-table">{documents.map((document) => <div className="document-row" key={document.id}><div><strong>{document.name}</strong><small>{document.kind.replace('_', ' ')} · {(document.size / 1024).toFixed(0)} KB · {document.pages || '—'} page{document.pages === 1 ? '' : 's'}</small></div><span className={`doc-status ${document.extractionStatus}`}>{document.extractionStatus.replaceAll('_', ' ')}</span><button className="text-button" onClick={() => openDocument(document.id)}>Open decrypted copy</button></div>)}</div>}</div><div className="panel"><div className="card-title"><div><h3>Extracted field review</h3><p>Every source-derived value needs an explicit confirmation before export.</p></div></div>{extractedFields.filter((field) => field.returnId === selectedReturn.id).length === 0 ? <p className="section-help">No reliable field candidates have been found yet.</p> : <div className="candidate-list">{extractedFields.filter((field) => field.returnId === selectedReturn.id).map((field) => <article className={`candidate ${field.confirmed ? 'confirmed' : ''}`} key={field.id}><div><span className="eyebrow">{Math.round(field.confidence * 100)}% confidence · page {field.page}</span><h4>{field.label}: {field.field === 'tds' || field.field.includes('Salary') || field.field.includes('Interest') ? formatInr(inputNumber(field.value)) : field.value}</h4><p>{field.excerpt || 'No preview text was retained.'}</p></div>{field.confirmed ? <span className="confirmed-pill">Confirmed</span> : <button className="secondary" onClick={() => applyExtractedField(field)}>Apply & confirm</button>}</article>)}</div>}</div></section>}
        {screen === 'review' && <section className="page-section"><div className="page-heading"><div><p className="eyebrow">Final preparation review</p><h2>Validation & export</h2></div><span className={`status status-${selectedReturn.status}`}>{statusLabel[selectedReturn.status]}</span></div><div className="two-col"><section className="panel"><h3>Validation results</h3>{issues.length ? <div className="issue-list">{issues.map((issue) => <article key={issue.id} className={`issue ${issue.severity}`}><span>{issue.severity === 'blocker' ? '!' : 'i'}</span><div><strong>{issue.title}</strong><p>{issue.detail}</p><small>{issue.section}</small></div></article>)}</div> : <p className="success-copy">No current issues.</p>}</section><section className="panel"><h3>Refund account</h3><div className="form-grid"><Field label="Bank name"><input value={selectedReturn.data.bankName} onChange={(e) => updateData({ bankName: e.target.value })} /></Field><Field label="Account number"><input value={selectedReturn.data.bankAccountNumber} onChange={(e) => updateData({ bankAccountNumber: e.target.value })} /></Field><Field label="IFSC"><input className="uppercase" value={selectedReturn.data.ifsc} onChange={(e) => updateData({ ifsc: e.target.value.toUpperCase() })} /></Field><Field label="Account type"><select value={selectedReturn.data.bankAccountType} onChange={(e) => updateData({ bankAccountType: e.target.value as TaxReturn['data']['bankAccountType'] })}><option value="SB">Savings</option><option value="CA">Current</option><option value="CC">Cash credit</option><option value="OD">Overdraft</option><option value="NRO">NRO</option><option value="OTH">Other</option></select></Field></div></section></div><div className="form-card export-card"><p className="eyebrow">Schema reference · {ASSESSMENT_YEAR}</p><h3>Prepare an official-utility handoff</h3><p>The downloaded JSON preserves this reviewed return, rule-pack version, calculations, and source-document metadata. It is intentionally <strong>not portal-submittable</strong>: the published schema requires registered software identifiers and a digest. Validate and generate the submission JSON in the Income Tax Department’s official utility or approved ERI software.</p><div className="export-actions"><button className="secondary" onClick={() => downloadReviewPdf(selectedReturn, documentsForReturn, issues)}>Download review PDF</button><button className="primary" disabled={blockers.length > 0} onClick={startReviewExport}>Download preparation JSON</button></div>{blockers.length === 0 && selectedReturn.status !== 'exported' && <button className="text-button" onClick={() => setStatus('ready_to_export')}>Mark ready to export</button>}</div></section>}
        {screen === 'filing' && <section className="page-section"><div className="page-heading"><div><p className="eyebrow">Manual official-portal workflow</p><h2>Submission & verification tracker</h2></div></div><div className="filing-layout"><section className="panel checklist"><h3>Finish outside this app</h3><ol><li>Open the Income Tax e-Filing portal and choose AY 2026–27.</li><li>Use the current official offline utility / approved ERI software to validate the final JSON.</li><li>Resolve portal validation errors and pay self-assessment tax if payable.</li><li>Submit the return and record the acknowledgement number below.</li><li>Complete e-verification or send ITR-V within the applicable official deadline.</li></ol><a href="https://www.incometax.gov.in/iec/foportal/help/offline-utility" target="_blank" rel="noreferrer">Open official offline-filing guidance ↗</a></section><section className="form-card"><h3>Record final outcome</h3><div className="form-grid"><Field label="Acknowledgement number"><input value={selectedReturn.data.acknowledgementNumber} onChange={(e) => updateData({ acknowledgementNumber: e.target.value })} /></Field><Field label="Submitted on"><input type="date" value={selectedReturn.data.submittedOn} onChange={(e) => updateData({ submittedOn: e.target.value })} /></Field><Field label="Verified on"><input type="date" value={selectedReturn.data.verifiedOn} onChange={(e) => updateData({ verifiedOn: e.target.value })} /></Field></div><div className="status-actions"><button className="secondary" onClick={() => setStatus('submitted')}>Mark submitted</button><button className="secondary" onClick={() => setStatus('verification_pending')}>Awaiting verification</button><button className="primary" onClick={() => { if (!selectedReturn.data.verifiedOn) updateData({ verifiedOn: today() }); setStatus('verified') }}>Mark verified</button></div></section></div></section>}
      </>}
    </main>
    {showClientForm && <div className="modal-backdrop"><form className="modal" onSubmit={createClient}><button type="button" className="close" onClick={() => setShowClientForm(false)}>×</button><p className="eyebrow">New ITR-1 return</p><h2>Add a client</h2><p>Taxpayer data is encrypted locally as soon as it is saved.</p><Field label="Client full name"><input autoFocus required value={clientDraft.fullName} onChange={(e) => setClientDraft({ ...clientDraft, fullName: e.target.value })} /></Field><Field label="PAN"><input className="uppercase" value={clientDraft.pan} onChange={(e) => setClientDraft({ ...clientDraft, pan: e.target.value.toUpperCase() })} /></Field><Field label="Email"><input type="email" value={clientDraft.email} onChange={(e) => setClientDraft({ ...clientDraft, email: e.target.value })} /></Field><Field label="Mobile"><input inputMode="numeric" value={clientDraft.phone} onChange={(e) => setClientDraft({ ...clientDraft, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })} /></Field><button className="primary wide">Create encrypted return</button></form></div>}
    {toast && <div className="toast">{toast}</div>}
  </div>
}
