from __future__ import annotations

import math
import subprocess
import textwrap
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / "demo"
FRAMES = DEMO / "frames"
AUDIO = DEMO / "audio"
SEGMENTS = DEMO / "segments"
OUT = DEMO / "ITR-1-Advisor-Workspace-Demo.mp4"
SCRIPT = DEMO / "demo-script.md"
SRT = DEMO / "demo-captions.srt"

W, H = 1920, 1080
FPS = 30

BG = "#edf2ec"
INK = "#172033"
MUTED = "#5d6b64"
GREEN = "#153b30"
LIME = "#d4ed62"
CARD = "#ffffff"
BORDER = "#d7e0d7"
WARNING = "#fff4dc"
WARNING_BORDER = "#efb44b"
BLUE = "#d8eaf0"


@dataclass
class Scene:
    title: str
    kicker: str
    bullets: list[str]
    narration: str
    visual: str


SCENES = [
    Scene(
        "ITR-1 Advisor Workspace",
        "AY 2026-27 tax-preparation demo",
        [
            "Local-first return preparation for Indian ITR-1",
            "Encrypted client vaults, document review, regime comparison",
            "Hosted demo: itr-filing-advisor.zylon-nolan.chatgpt.site",
        ],
        "This is ITR-1 Advisor Workspace, a local-first preparation tool for Indian income tax return form ITR-1 for assessment year twenty twenty six, twenty seven. It is designed for one preparer managing multiple client returns, with privacy, review, and official filing boundaries built in from the start.",
        "hero",
    ),
    Scene(
        "Private Vault First",
        "No cloud sync, no portal credentials",
        [
            "Create or unlock a passphrase-protected vault",
            "Client records and attached PDFs stay encrypted locally",
            "Forgotten passphrases cannot be recovered; reset starts fresh",
        ],
        "The first screen is the vault. Client records and documents are encrypted on the device using a passphrase. The app does not store Income Tax portal credentials and it does not sync taxpayer data to a cloud account. If the passphrase is lost, the app is honest about it: the vault cannot be recovered, only reset.",
        "vault",
    ),
    Scene(
        "Advisor Dashboard",
        "One preparer, many client returns",
        [
            "Track each client separately",
            "Lifecycle states: Draft, Review required, Exported, Verified",
            "Blockers and next steps are visible at a glance",
        ],
        "After unlocking, the preparer gets a dashboard for multiple clients. Each return has its own state, such as draft, review required, ready to export, submitted, or verified. The overview highlights blockers and shows what to fix next.",
        "dashboard",
    ),
    Scene(
        "Eligibility Screening",
        "Prevent wrong-form filing",
        [
            "Resident individual screening",
            "Income, house-property, capital-gain, and exclusion checks",
            "Ineligible cases are blocked from export",
        ],
        "The eligibility screen checks whether the client appears suitable for ITR-1. It covers conditions such as residential status, total income, house properties, foreign assets, business income, and limited section one twelve A gains. If the case does not fit ITR-1, export is blocked and the preparer is told why.",
        "eligibility",
    ),
    Scene(
        "Income And Regime Comparison",
        "Old vs new regime side by side",
        [
            "Enter salary, pension, interest, property, deductions, and payments",
            "Estimate old-regime and new-regime outcomes",
            "A regime must be selected before finalization",
        ],
        "The income screen captures the practical parts of the return: salary or pension, interest, house property, deductions, TDS, advance tax, self-assessment tax, challans, interest, and fees. The app compares old and new tax regimes side by side, and requires the preparer to choose one before export.",
        "income",
    ),
    Scene(
        "Document Review",
        "Assisted extraction, human confirmation",
        [
            "Attach Form 16, AIS/TIS, Form 26AS, and proof PDFs",
            "Machine-readable PDF text is processed on-device",
            "Every extracted value needs explicit confirmation",
        ],
        "Source documents can be attached to the encrypted vault. For machine-readable PDFs, the app suggests values and records the page and confidence. Nothing is silently trusted. Every imported number must be reviewed and explicitly confirmed before the return can move forward.",
        "documents",
    ),
    Scene(
        "Validation And Exports",
        "Review PDF plus preparation JSON",
        [
            "Required fields, unresolved differences, and unconfirmed values block export",
            "Review PDF helps the preparer and client check the return",
            "Preparation JSON is a handoff, not direct portal upload",
        ],
        "The review screen separates blockers from warnings. Once blockers are cleared, the app can export a readable review PDF and a preparation JSON. The JSON is intentionally a handoff file, not a direct portal upload, because the official schema requires registered software identifiers and a digest.",
        "export",
    ),
    Scene(
        "Official Filing Follow-up",
        "The app guides, but does not submit",
        [
            "Use the official portal, utility, or approved ERI for final validation",
            "Record acknowledgement number and submission date",
            "Track verification pending and verified outcomes",
        ],
        "Final filing still happens outside this app, through the official Income Tax portal, current offline utility, or an approved ERI workflow. The app then tracks the acknowledgement number, submitted date, and verification outcome so the preparer does not lose the last step.",
        "filing",
    ),
    Scene(
        "Built With Codex",
        "Architecture, implementation, tests, hosting",
        [
            "Codex helped turn the product plan into a working React and TypeScript app",
            "Used for rule research, secure vault design, bug fixes, tests, docs, and hosting",
            "The product itself keeps taxpayer data local and does not send it to AI services",
        ],
        "Codex was used throughout the build: shaping requirements, checking official constraints, writing the React and TypeScript implementation, testing tax and eligibility rules, generating documentation, fixing issues, and publishing the hosted demo. The product itself stays local-first and does not send taxpayer data to AI services.",
        "codex",
    ),
    Scene(
        "Ready To Share",
        "A practical privacy-first tax-prep workspace",
        [
            "Hosted demo is public and starts with an empty local vault per visitor",
            "Installable desktop packaging is scaffolded with Tauri",
            "Next: native installers, bundled OCR, future AY rule packs",
        ],
        "The result is a practical, privacy-first workspace for the preparation stage of ITR-1 filing. The hosted demo is shareable, and every visitor starts with their own empty browser-local vault. Next steps include native installers, bundled OCR, and separately reviewed rule packs for future assessment years.",
        "close",
    ),
]


def font(size: int, bold: bool = False):
    candidates = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/Supplemental/Helvetica.ttc",
        "/Library/Fonts/Arial.ttf",
    ]
    for path in candidates:
        if path and Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


F_TITLE = font(74, True)
F_H2 = font(42, True)
F_H3 = font(30, True)
F_BODY = font(30)
F_SMALL = font(22)
F_CAPTION = font(34, True)
F_KICKER = font(24, True)


def rounded(draw: ImageDraw.ImageDraw, box, radius=28, fill=CARD, outline=BORDER, width=2):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def text(draw, xy, content, fill=INK, font_obj=F_BODY, width=58, line_gap=8):
    lines = []
    for para in content.split("\n"):
        lines.extend(textwrap.wrap(para, width=width) or [""])
    x, y = xy
    for line in lines:
        draw.text((x, y), line, fill=fill, font=font_obj)
        y += font_obj.size + line_gap
    return y


def draw_header(draw, scene: Scene):
    draw.text((110, 76), scene.kicker.upper(), fill="#587066", font=F_KICKER)
    draw.text((110, 118), scene.title, fill=INK, font=F_TITLE)
    draw.rounded_rectangle((110, 220, 350, 232), radius=6, fill=LIME)


def draw_bullets(draw, scene: Scene, x=110, y=770, width=70):
    for item in scene.bullets:
        draw.ellipse((x, y + 9, x + 12, y + 21), fill=GREEN)
        y = text(draw, (x + 30, y), item, fill=INK, font_obj=F_BODY, width=width, line_gap=6) + 10


def caption(draw, scene: Scene):
    cap = textwrap.wrap(scene.narration, width=86)[0]
    draw.rounded_rectangle((150, 950, 1770, 1030), radius=22, fill="#10281fe8")
    draw.text((185, 972), cap[:132], fill="white", font=F_CAPTION)


def mock_sidebar(draw, x, y, h):
    rounded(draw, (x, y, x + 290, y + h), 18, fill=GREEN, outline=GREEN)
    draw.text((x + 32, y + 34), "ITR-1", fill="white", font=F_H3)
    draw.text((x + 32, y + 74), "Advisor", fill=LIME, font=F_H3)
    for i, name in enumerate(["Priya Sharma", "Rohan Mehta", "A. Kapoor"]):
        yy = y + 160 + i * 84
        fill = "#244f42" if i == 0 else "#173f32"
        draw.rounded_rectangle((x + 22, yy, x + 268, yy + 58), radius=14, fill=fill)
        draw.text((x + 42, yy + 13), name, fill="white", font=F_SMALL)
    draw.text((x + 32, y + h - 80), "Encrypted backup", fill="#c3d6ca", font=F_SMALL)


def mock_top_nav(draw, x, y, w):
    labels = ["Overview", "Taxpayer", "Income", "Documents", "Review", "Filing"]
    for i, label in enumerate(labels):
        xx = x + i * (w / len(labels))
        active = i in (0, 2, 3)
        draw.rounded_rectangle((xx, y, xx + 150, y + 42), radius=20, fill=GREEN if active else "#e5eee4")
        draw.text((xx + 20, y + 11), label, fill="white" if active else GREEN, font=F_SMALL)


def draw_visual(draw, scene: Scene):
    if scene.visual == "hero":
        rounded(draw, (930, 180, 1740, 700), 34, fill="#f9fcf7")
        mock_sidebar(draw, 970, 220, 430)
        rounded(draw, (1300, 230, 1695, 340), 18)
        draw.text((1328, 254), "3 export blockers", fill=INK, font=F_H2)
        rounded(draw, (1300, 372, 1695, 480), 18, fill=WARNING, outline=WARNING_BORDER)
        draw.text((1328, 397), "Choose tax regime", fill=INK, font=F_H3)
        rounded(draw, (1300, 512, 1695, 620), 18, fill=BLUE, outline="#9fc5d1")
        draw.text((1328, 537), "Review PDF ready", fill=INK, font=F_H3)
    elif scene.visual == "vault":
        rounded(draw, (1010, 170, 1660, 650), 36, fill="#fbfffb")
        draw.rounded_rectangle((1080, 230, 1140, 290), radius=18, fill=LIME)
        draw.text((1100, 240), "Rs", fill=GREEN, font=F_H3)
        draw.text((1080, 330), "Unlock your local vault", fill=INK, font=F_H2)
        rounded(draw, (1080, 420, 1585, 485), 12, fill="#ffffff")
        draw.text((1100, 438), "Vault passphrase", fill=MUTED, font=F_SMALL)
        rounded(draw, (1080, 520, 1585, 590), 12, fill=GREEN, outline=GREEN)
        draw.text((1235, 541), "Unlock workspace", fill="white", font=F_H3)
    elif scene.visual == "dashboard":
        rounded(draw, (850, 155, 1765, 710), 28, fill="#f9fcf7")
        mock_sidebar(draw, 890, 195, 475)
        mock_top_nav(draw, 1220, 210, 500)
        for i, (label, value) in enumerate([("Required review", "2"), ("Source docs", "3"), ("Eligibility", "OK")]):
            x = 1230 + i * 170
            rounded(draw, (x, 300, x + 150, 430), 16)
            draw.text((x + 18, 318), label, fill=MUTED, font=F_SMALL)
            draw.text((x + 18, 355), value, fill=INK, font=F_TITLE if value != "OK" else F_H2)
        rounded(draw, (1230, 470, 1690, 620), 18, fill=WARNING, outline=WARNING_BORDER)
        draw.text((1260, 500), "Next best step", fill=MUTED, font=F_SMALL)
        draw.text((1260, 535), "Resolve required items", fill=INK, font=F_H3)
    elif scene.visual == "eligibility":
        rounded(draw, (890, 155, 1740, 710), 28)
        draw.text((940, 205), "ITR-1 eligibility", fill=INK, font=F_H2)
        checks = ["Resident individual", "Income <= Rs. 50 lakh", "Up to two house properties", "No foreign assets", "No business income"]
        for i, label in enumerate(checks):
            y = 290 + i * 66
            draw.rounded_rectangle((950, y, 1000, y + 36), radius=18, fill="#dff0d2")
            draw.text((965, y + 3), "✓", fill=GREEN, font=F_H3)
            draw.text((1025, y), label, fill=INK, font=F_BODY)
        rounded(draw, (950, 620, 1665, 672), 12, fill=WARNING, outline=WARNING_BORDER)
        draw.text((975, 633), "Ineligible cases are blocked from export", fill=INK, font=F_SMALL)
    elif scene.visual == "income":
        rounded(draw, (860, 145, 1760, 725), 28)
        draw.text((910, 190), "Old vs New Regime", fill=INK, font=F_H2)
        for i, (name, amt, tag) in enumerate([("Old regime", "Rs. 18,200 payable", "Use this regime"), ("New regime", "Rs. 7,800 refund", "Selected")]):
            x = 930 + i * 390
            fill = "#fbfff5" if i == 1 else "#f5f8f3"
            outline = "#7aa933" if i == 1 else BORDER
            rounded(draw, (x, 295, x + 340, 535), 22, fill=fill, outline=outline, width=4 if i == 1 else 2)
            draw.text((x + 30, 330), name, fill=GREEN, font=F_H3)
            draw.text((x + 30, 390), amt, fill=INK, font=F_H2)
            draw.text((x + 30, 480), tag, fill="#57821a", font=F_SMALL)
        rounded(draw, (930, 585, 1660, 660), 16, fill=BLUE, outline="#9fc5d1")
        draw.text((955, 608), "Deductions, TDS, challans, interest and fees are tracked", fill=INK, font=F_SMALL)
    elif scene.visual == "documents":
        rounded(draw, (870, 145, 1760, 730), 28)
        draw.text((920, 190), "Documents and extracted values", fill=INK, font=F_H2)
        for i, doc in enumerate(["Form 16", "AIS / TIS", "Form 26AS"]):
            x = 930 + i * 240
            rounded(draw, (x, 275, x + 205, 395), 18, fill="#f7faf5", outline="#a7baaa")
            draw.text((x + 28, 315), doc, fill=INK, font=F_H3)
        rounded(draw, (930, 460, 1660, 620), 18, fill="#fbfdf9")
        draw.text((960, 490), "Gross salary: Rs. 12,40,000", fill=INK, font=F_H3)
        draw.text((960, 538), "92% confidence - page 2 - Apply & confirm", fill=MUTED, font=F_SMALL)
    elif scene.visual == "export":
        rounded(draw, (880, 150, 1745, 720), 28)
        draw.text((930, 200), "Validation and export", fill=INK, font=F_H2)
        rounded(draw, (935, 295, 1290, 515), 18, fill="#fff7f2", outline="#ed705b")
        draw.text((965, 330), "Blockers", fill="#a73d2b", font=F_H3)
        draw.text((965, 380), "Confirm extracted values", fill=INK, font=F_SMALL)
        draw.text((965, 420), "Choose tax regime", fill=INK, font=F_SMALL)
        rounded(draw, (1340, 295, 1665, 515), 18, fill="#f6faed", outline="#cdddaf")
        draw.text((1370, 330), "Exports", fill=GREEN, font=F_H3)
        draw.text((1370, 385), "Review PDF", fill=INK, font=F_SMALL)
        draw.text((1370, 425), "Preparation JSON", fill=INK, font=F_SMALL)
        rounded(draw, (935, 570, 1665, 655), 16, fill=WARNING, outline=WARNING_BORDER)
        draw.text((965, 596), "Final portal JSON must be validated in official utility", fill=INK, font=F_SMALL)
    elif scene.visual == "filing":
        rounded(draw, (890, 150, 1745, 720), 28)
        draw.text((940, 200), "Submission tracker", fill=INK, font=F_H2)
        steps = ["Validate in official portal/utility", "Pay self-assessment tax if needed", "Submit and save acknowledgement", "Complete e-verification"]
        for i, label in enumerate(steps):
            y = 305 + i * 72
            draw.rounded_rectangle((955, y, 995, y + 40), radius=20, fill=GREEN)
            draw.text((969, y + 6), str(i + 1), fill="white", font=F_SMALL)
            draw.text((1025, y + 5), label, fill=INK, font=F_BODY)
        rounded(draw, (955, 625, 1665, 675), 12, fill=BLUE, outline="#9fc5d1")
        draw.text((980, 638), "Status: Verification pending -> Verified", fill=INK, font=F_SMALL)
    elif scene.visual == "codex":
        rounded(draw, (900, 165, 1715, 700), 28)
        draw.text((950, 215), "Codex build loop", fill=INK, font=F_H2)
        labels = ["Plan", "Implement", "Test", "Deploy"]
        for i, label in enumerate(labels):
            x = 960 + i * 175
            draw.ellipse((x, 350, x + 120, 470), fill=GREEN)
            draw.text((x + 28, 390), label, fill="white", font=F_SMALL)
            if i < 3:
                draw.line((x + 125, 410, x + 165, 410), fill="#8aa196", width=6)
        draw.text((950, 550), "Architecture, tax rules, vault security, tests, docs, hosting", fill=MUTED, font=F_BODY)
    else:
        rounded(draw, (890, 160, 1740, 700), 32, fill="#f9fcf7")
        draw.text((940, 220), "Shareable demo link", fill=INK, font=F_H2)
        rounded(draw, (940, 315, 1685, 395), 16, fill=GREEN, outline=GREEN)
        draw.text((985, 338), "itr-filing-advisor.zylon-nolan.chatgpt.site", fill="white", font=F_H3)
        draw.text((940, 475), "Each visitor starts with their own empty local vault.", fill=INK, font=F_BODY)
        draw.text((940, 535), "Your local taxpayer data is not published.", fill=MUTED, font=F_BODY)


def render_scene(scene: Scene, index: int) -> Path:
    image = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(image, "RGBA")
    draw_header(draw, scene)
    draw_bullets(draw, scene)
    draw_visual(draw, scene)
    caption(draw, scene)
    draw.text((110, 1010), f"ITR-1 Advisor Workspace demo - Scene {index + 1:02d}", fill="#6b7c72", font=F_SMALL)
    path = FRAMES / f"scene_{index:02d}.png"
    image.save(path)
    return path


def run(command: list[str]):
    subprocess.run(command, check=True)


def duration(path: Path) -> float:
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        check=True,
        text=True,
        capture_output=True,
    )
    return float(result.stdout.strip())


def srt_time(seconds: float) -> str:
    millis = int(round((seconds - math.floor(seconds)) * 1000))
    whole = int(seconds)
    h = whole // 3600
    m = (whole % 3600) // 60
    s = whole % 60
    return f"{h:02d}:{m:02d}:{s:02d},{millis:03d}"


def make_audio(scene: Scene, index: int) -> Path:
    txt = AUDIO / f"scene_{index:02d}.txt"
    aiff = AUDIO / f"scene_{index:02d}.aiff"
    wav = AUDIO / f"scene_{index:02d}.wav"
    txt.write_text(scene.narration, encoding="utf-8")
    try:
        run(["say", "-v", "Aman", "-r", "178", "-o", str(aiff), "-f", str(txt)])
    except subprocess.CalledProcessError:
        run(["say", "-r", "178", "-o", str(aiff), "-f", str(txt)])
    run(["ffmpeg", "-y", "-i", str(aiff), "-ar", "48000", "-ac", "2", str(wav)])
    return wav


def estimated_duration(scene: Scene) -> float:
    words = len(scene.narration.split())
    return max(8.0, min(16.0, words / 2.55))


def make_segment(frame: Path, scene: Scene, index: int) -> tuple[Path, float]:
    dur = estimated_duration(scene)
    out = SEGMENTS / f"segment_{index:02d}.mp4"
    run([
        "ffmpeg", "-y",
        "-loop", "1", "-t", f"{dur:.3f}", "-i", str(frame),
        "-f", "lavfi", "-t", f"{dur:.3f}", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
        "-vf", "format=yuv420p",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
        "-c:a", "aac", "-b:a", "160k",
        "-shortest", str(out),
    ])
    return out, dur


def main():
    for directory in [FRAMES, AUDIO, SEGMENTS]:
        directory.mkdir(parents=True, exist_ok=True)

    script_lines = ["# ITR-1 Advisor Workspace Demo Script", ""]
    srt_lines = []
    concat = DEMO / "concat.txt"
    concat_lines = []
    current = 0.0

    for i, scene in enumerate(SCENES):
        frame = render_scene(scene, i)
        segment, dur = make_segment(frame, scene, i)
        concat_lines.append(f"file '{segment.as_posix()}'")
        script_lines.extend([f"## {i + 1}. {scene.title}", "", scene.narration, ""])
        srt_lines.extend([
            str(i + 1),
            f"{srt_time(current)} --> {srt_time(current + dur)}",
            scene.narration,
            "",
        ])
        current += dur

    concat.write_text("\n".join(concat_lines) + "\n", encoding="utf-8")
    SCRIPT.write_text("\n".join(script_lines), encoding="utf-8")
    SRT.write_text("\n".join(srt_lines), encoding="utf-8")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat), "-c", "copy", str(OUT)])
    print(OUT)
    print(f"Duration: {duration(OUT):.1f} seconds")


if __name__ == "__main__":
    main()
