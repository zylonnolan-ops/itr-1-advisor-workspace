from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import (
    Flowable,
    KeepTogether,
    ListFlowable,
    ListItem,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output" / "pdf" / "ITR-1-Advisor-Workspace-User-Guide.pdf"


class Rule(Flowable):
    def __init__(self, color=colors.HexColor("#d7dde8"), width=0.8):
        super().__init__()
        self.color = color
        self.width = width
        self.height = 0.18 * cm

    def wrap(self, avail_width, avail_height):
        self.avail_width = avail_width
        return avail_width, self.height

    def draw(self):
        self.canv.setStrokeColor(self.color)
        self.canv.setLineWidth(self.width)
        self.canv.line(0, self.height / 2, self.avail_width, self.height / 2)


def footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#687386"))
    canvas.drawString(doc.leftMargin, 1.2 * cm, "ITR-1 Advisor Workspace - AY 2026-27 user guide")
    canvas.drawRightString(A4[0] - doc.rightMargin, 1.2 * cm, f"Page {doc.page}")
    canvas.restoreState()


def styles():
    base = getSampleStyleSheet()
    base.add(
        ParagraphStyle(
            name="TitleCustom",
            parent=base["Title"],
            fontName="Helvetica-Bold",
            fontSize=24,
            leading=30,
            textColor=colors.HexColor("#172033"),
            alignment=TA_LEFT,
            spaceAfter=12,
        )
    )
    base.add(
        ParagraphStyle(
            name="Subtitle",
            parent=base["BodyText"],
            fontName="Helvetica",
            fontSize=11.5,
            leading=17,
            textColor=colors.HexColor("#445066"),
            spaceAfter=18,
        )
    )
    base.add(
        ParagraphStyle(
            name="Section",
            parent=base["Heading1"],
            fontName="Helvetica-Bold",
            fontSize=15,
            leading=20,
            textColor=colors.HexColor("#172033"),
            spaceBefore=16,
            spaceAfter=7,
        )
    )
    base.add(
        ParagraphStyle(
            name="Subsection",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=11.2,
            leading=15,
            textColor=colors.HexColor("#223047"),
            spaceBefore=7,
            spaceAfter=4,
        )
    )
    base.add(
        ParagraphStyle(
            name="BodyCustom",
            parent=base["BodyText"],
            fontName="Helvetica",
            fontSize=9.6,
            leading=14.2,
            textColor=colors.HexColor("#283449"),
            spaceAfter=6,
        )
    )
    base.add(
        ParagraphStyle(
            name="Small",
            parent=base["BodyText"],
            fontName="Helvetica",
            fontSize=8.2,
            leading=11,
            textColor=colors.HexColor("#5b6678"),
            spaceAfter=4,
        )
    )
    base.add(
        ParagraphStyle(
            name="Note",
            parent=base["BodyText"],
            fontName="Helvetica",
            fontSize=9,
            leading=13,
            textColor=colors.HexColor("#26344b"),
            leftIndent=8,
            rightIndent=8,
            spaceBefore=4,
            spaceAfter=6,
            borderColor=colors.HexColor("#bdd7ea"),
            borderWidth=0.8,
            borderPadding=7,
            backColor=colors.HexColor("#f4f9fd"),
        )
    )
    base.add(
        ParagraphStyle(
            name="Warning",
            parent=base["Note"],
            borderColor=colors.HexColor("#f0c36d"),
            backColor=colors.HexColor("#fff8e6"),
        )
    )
    base.add(
        ParagraphStyle(
            name="TableHead",
            parent=base["BodyText"],
            fontName="Helvetica-Bold",
            fontSize=8.8,
            leading=11,
            textColor=colors.white,
            alignment=TA_CENTER,
        )
    )
    base.add(
        ParagraphStyle(
            name="TableCell",
            parent=base["BodyText"],
            fontName="Helvetica",
            fontSize=8.4,
            leading=11.3,
            textColor=colors.HexColor("#26344b"),
        )
    )
    return base


def p(text, style_name="BodyCustom"):
    return Paragraph(text, STYLES[style_name])


def bullets(items):
    return ListFlowable(
        [ListItem(p(item), leftIndent=12) for item in items],
        bulletType="bullet",
        leftIndent=16,
        bulletFontName="Helvetica",
        bulletFontSize=8,
    )


def numbers(items):
    return ListFlowable(
        [ListItem(p(item), leftIndent=14) for item in items],
        bulletType="1",
        leftIndent=18,
        bulletFontName="Helvetica-Bold",
        bulletFontSize=8.8,
    )


def step(title, items):
    return [KeepTogether([p(title, "Subsection"), numbers(items), Spacer(1, 4)])]


def screen_table():
    rows = [
        [p("Screen", "TableHead"), p("Use it for", "TableHead"), p("Plain-English meaning", "TableHead")],
        [p("Overview", "TableCell"), p("Seeing the return status, blockers, and next step.", "TableCell"), p("Your dashboard for this client.", "TableCell")],
        [p("Taxpayer & eligibility", "TableCell"), p("Entering identity details and checking whether ITR-1 is allowed.", "TableCell"), p("The app asks: is this person eligible for this simple return form?", "TableCell")],
        [p("Income & deductions", "TableCell"), p("Entering salary, house property, other income, deductions, taxes paid, and challans.", "TableCell"), p("The money section.", "TableCell")],
        [p("Documents", "TableCell"), p("Attaching PDFs and confirming suggested values.", "TableCell"), p("The app can help read documents, but you must approve every imported number.", "TableCell")],
        [p("Review & export", "TableCell"), p("Fixing blockers, choosing a regime, downloading review PDF and preparation JSON.", "TableCell"), p("The final check before leaving the app.", "TableCell")],
        [p("Filing follow-up", "TableCell"), p("Recording submission, acknowledgement, and verification.", "TableCell"), p("A tracker for what you finished on the official portal.", "TableCell")],
    ]
    table = Table(rows, colWidths=[3.0 * cm, 6.7 * cm, 5.3 * cm], repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#26344b")),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#d3dbe8")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#fbfcfe")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.HexColor("#fbfcfe"), colors.white]),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return table


def build_story():
    story = []

    story.append(p("ITR-1 Advisor Workspace", "TitleCustom"))
    story.append(p("Step-by-step user guide in simple language for AY 2026-27", "Subtitle"))
    story.append(
        p(
            "This guide explains how to use the local desktop application to prepare and review an ITR-1 return. "
            "The app helps with data entry, document review, tax-regime comparison, review reports, encrypted backups, "
            "and filing-status tracking. It does not log in to the Income Tax portal and it does not submit the return for you.",
            "BodyCustom",
        )
    )
    story.append(
        p(
            "<b>Important:</b> Treat this app as a preparation workspace. The final upload and validation must be done through the "
            "Income Tax Department portal, the current official offline utility, or an approved ERI product. Check current official "
            "rules before filing.",
            "Warning",
        )
    )
    story.append(Rule())

    story.append(p("Before You Start", "Section"))
    story.append(
        bullets(
            [
                "Keep the client's PAN, Aadhaar-linked contact details, address, bank details, Form 16, AIS/TIS, Form 26AS, deduction proofs, and tax payment challans ready.",
                "Use this app only for AY 2026-27 ITR-1 cases. If the client is not eligible for ITR-1, stop and use the correct return form or a tax professional's review path.",
                "Choose a strong vault passphrase. If you forget it, the app cannot recover the encrypted vault.",
                "Remember that exported files saved outside the vault, such as review PDFs and JSON handoff files, are not automatically encrypted.",
            ]
        )
    )

    story.append(p("What Each Screen Does", "Section"))
    story.append(screen_table())

    story.append(PageBreak())

    story.append(p("Step 1 - Open Or Create The Vault", "Section"))
    story.extend(
        step(
            "First time using the app",
            [
                "Open the application.",
                "Enter a strong vault passphrase.",
                "Create the vault.",
                "Store the passphrase somewhere reliable. The app cannot reset it for you.",
            ],
        )
    )
    story.extend(
        step(
            "Returning later",
            [
                "Open the application.",
                "Enter the same vault passphrase.",
                "Unlock the vault to see your saved clients.",
            ],
        )
    )
    story.append(
        p(
            "The vault locks itself after 15 minutes of inactivity. You can also use <b>Lock vault</b> when you step away.",
            "Note",
        )
    )

    story.append(p("Step 2 - Add A Client", "Section"))
    story.extend(
        step(
            "Create the client return",
            [
                "Click <b>New client</b>.",
                "Enter the client's full name, PAN, email, and mobile number.",
                "Click <b>Create encrypted return</b>.",
                "The client appears in the left sidebar. Select the client whenever you want to work on that return.",
            ],
        )
    )
    story.append(
        p(
            "You can manage many client returns in one local vault. Each return has its own status, such as Draft, Review required, Ready to export, Exported, Submitted, Verification pending, and Verified.",
            "BodyCustom",
        )
    )

    story.append(p("Step 3 - Fill Taxpayer Details And Eligibility", "Section"))
    story.extend(
        step(
            "Enter identity details",
            [
                "Open <b>Taxpayer & eligibility</b>.",
                "Fill name, PAN, date of birth, father's name, mobile number, and email.",
                "Enter address, state code, PIN code, filing section, and place of verification.",
                "For a revised return, enter the original acknowledgement number and original filing date.",
            ],
        )
    )
    story.extend(
        step(
            "Answer ITR-1 eligibility questions",
            [
                "Confirm whether the taxpayer is a resident individual.",
                "Answer the exclusion questions honestly, such as director status, unlisted shares, foreign assets or income, business income, and other cases not supported by ITR-1.",
                "If the app shows an eligibility blocker, do not export. Use the correct form or get the case reviewed.",
            ],
        )
    )

    story.append(p("Step 4 - Enter Income, Deductions, And Taxes Paid", "Section"))
    story.extend(
        step(
            "Enter income",
            [
                "Open <b>Income & deductions</b>.",
                "Enter salary or pension figures from Form 16.",
                "Enter house-property details. The app supports up to two house properties for its ITR-1 screening.",
                "Enter eligible other income, such as interest income, and agricultural income if applicable.",
                "Enter limited section 112A gains only if the case remains within the app's supported ITR-1 conditions.",
            ],
        )
    )
    story.extend(
        step(
            "Enter deductions and payments",
            [
                "Enter old-regime deductions such as 80C, 80CCD(1B), 80D, 80E, 80G, 80TTA, 80TTB, and other eligible deductions.",
                "Enter TDS, advance tax, self-assessment tax, and challan details.",
                "Use the side-by-side tax comparison to see the estimated old-regime and new-regime outcome.",
                "Choose one tax regime before final review.",
            ],
        )
    )
    story.append(
        p(
            "The app estimates both regimes, but it is still your responsibility to check the result against the latest official utility and supporting documents.",
            "Warning",
        )
    )

    story.append(PageBreak())

    story.append(p("Step 5 - Attach And Review Documents", "Section"))
    story.extend(
        step(
            "Attach source PDFs",
            [
                "Open <b>Documents</b>.",
                "Upload Form 16, AIS/TIS, Form 26AS, deduction proofs, or other supporting PDFs.",
                "The app encrypts the original PDF attachment in the vault.",
                "For machine-readable PDFs, the app tries to extract likely values. For scanned PDFs, keep the document for manual review.",
            ],
        )
    )
    story.extend(
        step(
            "Confirm extracted values",
            [
                "Look at each suggested value under <b>Extracted field review</b>.",
                "Check the document page, confidence, and preview text.",
                "Click <b>Apply & confirm</b> only when the value is correct.",
                "If a suggestion is wrong or missing, enter the value manually in the relevant screen.",
            ],
        )
    )
    story.append(
        p(
            "A value found in a document is not automatically trusted. The app blocks export until every imported value has been confirmed.",
            "Note",
        )
    )

    story.append(p("Step 6 - Resolve Validation Issues", "Section"))
    story.extend(
        step(
            "Use the Review & export screen",
            [
                "Open <b>Review & export</b>.",
                "Read the validation list.",
                "Fix anything marked as a blocker, such as missing required fields, no tax-regime selection, unconfirmed extracted values, unresolved eligibility failures, or missing bank details.",
                "Treat warnings as review points. They may not stop export, but they deserve attention.",
            ],
        )
    )
    story.append(
        p(
            "A blocker means the app is deliberately refusing to produce the handoff file because the return is not ready enough for review.",
            "BodyCustom",
        )
    )

    story.append(p("Step 7 - Download The Review PDF And Preparation JSON", "Section"))
    story.extend(
        step(
            "Export files",
            [
                "Once blockers are cleared, download the <b>review PDF</b>.",
                "Read the review PDF carefully with the client data and source documents open.",
                "Download the <b>preparation JSON</b> only after the return has been reviewed.",
                "Store exported files carefully. Files saved outside the vault are not automatically encrypted.",
            ],
        )
    )
    story.append(
        p(
            "<b>Very important:</b> The exported preparation JSON is not a direct portal-upload file. The official AY 2026-27 schema requires registered software identifiers and a digest. Use the current Income Tax Department offline utility or approved ERI software to validate and create the final submission JSON.",
            "Warning",
        )
    )

    story.append(PageBreak())

    story.append(p("Step 8 - Finish Filing Outside The App", "Section"))
    story.extend(
        step(
            "Official portal or utility work",
            [
                "Open the Income Tax e-Filing portal or the current official offline utility.",
                "Select the correct assessment year and return type.",
                "Use the app's reviewed figures as preparation material.",
                "Validate the return in the official utility or portal workflow.",
                "Resolve any official validation errors.",
                "Pay any remaining self-assessment tax if payable.",
                "Submit the return through the official workflow.",
            ],
        )
    )
    story.extend(
        step(
            "Record the outcome in the app",
            [
                "Open <b>Filing follow-up</b>.",
                "Enter the acknowledgement number and submitted date.",
                "Mark the return as <b>Submitted</b>.",
                "After e-verification or ITR-V completion, enter the verified date.",
                "Mark the return as <b>Verified</b>.",
            ],
        )
    )
    story.append(
        p(
            "Submitting is not the end. Verification is required. If verification is deferred, follow the current official deadline shown by the portal.",
            "Warning",
        )
    )

    story.append(p("Backups And Safety", "Section"))
    story.extend(
        step(
            "Create an encrypted backup",
            [
                "Click <b>Download encrypted backup</b> from the sidebar/footer area.",
                "Keep the backup somewhere secure.",
                "Do not share the backup casually. It contains encrypted client records and encrypted document records.",
                "To restore, use the restore option on the vault screen and unlock with the correct passphrase.",
            ],
        )
    )
    story.append(
        bullets(
            [
                "Never store the vault passphrase inside the app.",
                "Lock the vault before leaving the computer.",
                "Treat exported PDFs and JSON files as sensitive taxpayer data.",
                "Delete unnecessary decrypted copies after use.",
            ]
        )
    )

    story.append(p("Quick Checklist", "Section"))
    checklist = [
        "Vault created or unlocked.",
        "Client return created.",
        "Taxpayer identity and address completed.",
        "ITR-1 eligibility has no blockers.",
        "Income, deductions, taxes paid, and bank details entered.",
        "Source documents attached and all imported values confirmed.",
        "Old vs new tax regime reviewed and one regime selected.",
        "Validation blockers cleared.",
        "Review PDF downloaded and checked.",
        "Preparation JSON downloaded only after review.",
        "Final validation and upload completed in the official portal/utility/approved ERI workflow.",
        "Acknowledgement and verification outcome recorded in the app.",
        "Encrypted backup downloaded and stored securely.",
    ]
    story.append(bullets(checklist))

    story.append(Rule())
    story.append(
        p(
            "Disclaimer: This guide explains how to operate the application. It is not tax, legal, or financial advice. Always compare the final return with current official Income Tax Department guidance before filing.",
            "Small",
        )
    )

    return story


STYLES = styles()


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    document = SimpleDocTemplate(
        str(OUTPUT),
        pagesize=A4,
        rightMargin=1.8 * cm,
        leftMargin=1.8 * cm,
        topMargin=1.8 * cm,
        bottomMargin=1.9 * cm,
        title="ITR-1 Advisor Workspace User Guide",
        author="Codex",
        subject="Plain-English user guide for using the ITR-1 Advisor Workspace application",
    )
    document.build(build_story(), onFirstPage=footer, onLaterPages=footer)
    print(OUTPUT)


if __name__ == "__main__":
    main()
