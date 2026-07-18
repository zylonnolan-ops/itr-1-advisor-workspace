from __future__ import annotations

import subprocess
import textwrap
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
AUDIO_FILE = Path("/Users/mashnuno/Downloads/ITR-1_Speech.m4a")
DEMO = ROOT / "demo"
FRAMES = DEMO / "recorded_frames"
SEGMENTS = DEMO / "recorded_segments"
OUT = DEMO / "ITR-1-Advisor-Workspace-Recorded-Demo.mp4"
SRT = DEMO / "ITR-1-Advisor-Workspace-Recorded-Demo.srt"

W, H = 1920, 1080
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
    caption: str
    visual: str


SCENES = [
    Scene(
        "ITR-1 Advisor Workspace",
        "Local-first tax-prep app",
        [
            "Indian ITR-1 preparation for AY 2026-27",
            "Built for one preparer managing multiple clients",
            "Privacy-first workflow from intake to verification",
        ],
        "Hi, this is ITR-1 Advisor Workspace, a local-first app for preparing Indian ITR-1 returns for assessment year 2026-27.",
        "hero",
    ),
    Scene(
        "Encrypted Vault",
        "Client data stays local",
        [
            "Passphrase-protected client records",
            "Encrypted tax documents and backups",
            "No portal credentials or cloud sync",
        ],
        "It starts with an encrypted vault, so client records and tax documents stay on the preparer's device.",
        "vault",
    ),
    Scene(
        "Advisor Dashboard",
        "Many clients, one workspace",
        [
            "Separate returns for each client",
            "Draft, review, export, submitted, pending, verified",
            "Blockers and next actions are visible immediately",
        ],
        "The dashboard lets one preparer manage multiple clients and track each return from draft to review, export, submission, verification pending, and verified.",
        "dashboard",
    ),
    Scene(
        "Eligibility & Tax Inputs",
        "Prepare the return with guardrails",
        [
            "ITR-1 eligibility checks",
            "Taxpayer, income, deductions, payments, bank details, challans",
            "Old vs new regime comparison",
        ],
        "The app checks ITR-1 eligibility, captures taxpayer details, income, deductions, tax payments, bank details, and challans, then compares the old and new tax regimes side by side.",
        "eligibility_income",
    ),
    Scene(
        "Document Review",
        "Assistive extraction, explicit confirmation",
        [
            "Attach Form 16, AIS/TIS, and Form 26AS PDFs",
            "Suggested values include page/source context",
            "Every imported value must be confirmed",
        ],
        "It can attach Form 16, AIS/TIS, and Form 26AS PDFs, suggest extracted values with source-page context, and requires every imported value to be confirmed.",
        "documents",
    ),
    Scene(
        "Export Blockers",
        "Review before handoff",
        [
            "Missing fields and ineligible cases block export",
            "Unresolved review items stay visible",
            "Unconfirmed extracted data cannot move forward",
        ],
        "Before export, blockers catch missing fields, ineligible cases, unresolved review items, and unconfirmed data.",
        "blockers",
    ),
    Scene(
        "Review PDF And Filing Tracker",
        "Guide the official workflow",
        [
            "Review PDF and preparation JSON",
            "No portal login or submission by the app",
            "Track acknowledgement and e-verification outcome",
        ],
        "Finally, it creates a review PDF and preparation JSON, then guides official portal submission and verification tracking without logging into the portal.",
        "export",
    ),
]


def run(command: list[str], capture: bool = False):
    return subprocess.run(command, check=True, text=True, capture_output=capture)


def ffprobe_duration(path: Path) -> float:
    result = run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        capture=True,
    )
    return float(result.stdout.strip())


def font(size: int, bold: bool = False):
    candidates = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/Supplemental/Helvetica.ttc",
    ]
    for candidate in candidates:
        if candidate and Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()


F_TITLE = font(68, True)
F_H2 = font(42, True)
F_H3 = font(30, True)
F_BODY = font(31)
F_SMALL = font(23)
F_CAPTION = font(33, True)
F_KICKER = font(24, True)


def wrap(text: str, width: int) -> list[str]:
    return textwrap.wrap(text, width=width)


def draw_wrapped(draw: ImageDraw.ImageDraw, xy, content: str, fnt, fill=INK, width=52, line_gap=9):
    x, y = xy
    for line in wrap(content, width):
        draw.text((x, y), line, fill=fill, font=fnt)
        y += fnt.size + line_gap
    return y


def rounded(draw: ImageDraw.ImageDraw, box, radius=24, fill=CARD, outline=BORDER, width=2):
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def header(draw: ImageDraw.ImageDraw, scene: Scene):
    draw.text((110, 76), scene.kicker.upper(), fill="#587066", font=F_KICKER)
    draw.text((110, 120), scene.title, fill=INK, font=F_TITLE)
    draw.rounded_rectangle((110, 224, 360, 237), radius=7, fill=LIME)


def bullets(draw: ImageDraw.ImageDraw, scene: Scene):
    y = 760
    for item in scene.bullets:
        draw.ellipse((112, y + 12, 126, y + 26), fill=GREEN)
        y = draw_wrapped(draw, (144, y), item, F_BODY, width=60, line_gap=6) + 8


def caption(draw: ImageDraw.ImageDraw, scene: Scene):
    draw.rounded_rectangle((135, 918, 1785, 1038), radius=24, fill="#10281fee")
    lines = wrap(scene.caption, 98)[:2]
    y = 938 if len(lines) == 2 else 962
    for line in lines:
        draw.text((175, y), line, fill="white", font=F_CAPTION)
        y += 42


def checkmark(draw: ImageDraw.ImageDraw, x: int, y: int):
    draw.line((x, y + 20, x + 12, y + 32), fill=GREEN, width=5)
    draw.line((x + 12, y + 32, x + 34, y + 8), fill=GREEN, width=5)


def sidebar(draw, x, y, h):
    rounded(draw, (x, y, x + 285, y + h), 22, fill=GREEN, outline=GREEN)
    draw.text((x + 30, y + 34), "ITR-1", fill="white", font=F_H3)
    draw.text((x + 30, y + 75), "Advisor", fill=LIME, font=F_H3)
    for index, name in enumerate(["Priya Sharma", "Rohan Mehta", "A. Kapoor"]):
        yy = y + 150 + index * 76
        draw.rounded_rectangle((x + 24, yy, x + 260, yy + 54), radius=14, fill="#225747" if index == 0 else "#174638")
        draw.text((x + 42, yy + 15), name, fill="white", font=F_SMALL)
    draw.text((x + 32, y + h - 70), "Encrypted backup", fill="#c3d6ca", font=F_SMALL)


def pill(draw, xy, text, active=False):
    x, y = xy
    fill = GREEN if active else "#e5eee4"
    draw.rounded_rectangle((x, y, x + 155, y + 44), radius=22, fill=fill)
    draw.text((x + 22, y + 12), text, fill="white" if active else GREEN, font=F_SMALL)


def visual(draw: ImageDraw.ImageDraw, scene: Scene):
    if scene.visual == "hero":
        rounded(draw, (885, 165, 1740, 705), 34, fill="#f9fcf7")
        sidebar(draw, 930, 210, 450)
        rounded(draw, (1275, 235, 1678, 345), 20)
        draw.text((1304, 260), "ITR-1 eligibility", fill=INK, font=F_H3)
        draw.text((1304, 302), "Eligible with review", fill=GREEN, font=F_H3)
        rounded(draw, (1275, 385, 1678, 495), 20, fill=BLUE, outline="#9fc5d1")
        draw.text((1304, 418), "Old vs New Regime", fill=INK, font=F_H3)
        rounded(draw, (1275, 535, 1678, 640), 20, fill=WARNING, outline=WARNING_BORDER)
        draw.text((1304, 566), "Export blockers: 0", fill=INK, font=F_H3)
    elif scene.visual == "vault":
        rounded(draw, (1010, 165, 1665, 675), 36, fill="#fbfffb")
        draw.rounded_rectangle((1080, 230, 1142, 292), radius=18, fill=LIME)
        draw.text((1097, 240), "Rs", fill=GREEN, font=F_H3)
        draw.text((1080, 340), "Unlock local vault", fill=INK, font=F_H2)
        rounded(draw, (1080, 430, 1585, 492), 12)
        draw.text((1100, 448), "Vault passphrase", fill=MUTED, font=F_SMALL)
        rounded(draw, (1080, 532, 1585, 600), 12, fill=GREEN, outline=GREEN)
        draw.text((1245, 552), "Unlock workspace", fill="white", font=F_H3)
    elif scene.visual == "dashboard":
        rounded(draw, (850, 145, 1765, 715), 28, fill="#f9fcf7")
        sidebar(draw, 890, 190, 480)
        for i, label in enumerate(["Overview", "Taxpayer", "Income", "Docs", "Review"]):
            pill(draw, (1220 + i * 112, 210), label, active=i in (0, 2, 4))
        for i, (label, value) in enumerate([("Required review", "2"), ("Source docs", "3"), ("Status", "Review")]):
            x = 1230 + i * 172
            rounded(draw, (x, 305, x + 155, 440), 16)
            draw.text((x + 18, 325), label, fill=MUTED, font=F_SMALL)
            draw.text((x + 18, 366), value, fill=INK, font=F_H2)
        rounded(draw, (1230, 485, 1695, 630), 18, fill=WARNING, outline=WARNING_BORDER)
        draw.text((1260, 515), "Next best step", fill=MUTED, font=F_SMALL)
        draw.text((1260, 552), "Resolve required items", fill=INK, font=F_H3)
    elif scene.visual == "eligibility_income":
        rounded(draw, (850, 145, 1765, 720), 28)
        draw.text((905, 195), "Eligibility + tax inputs", fill=INK, font=F_H2)
        for i, item in enumerate(["Resident individual", "Income <= Rs. 50 lakh", "Up to two house properties", "No excluded income"]):
            y = 285 + i * 58
            draw.rounded_rectangle((920, y, 962, y + 42), radius=21, fill="#dff0d2")
            checkmark(draw, 929, y + 4)
            draw.text((990, y + 6), item, fill=INK, font=F_BODY)
        for i, (name, amount) in enumerate([("Old regime", "Rs. 18,200 payable"), ("New regime", "Rs. 7,800 refund")]):
            x = 930 + i * 390
            rounded(draw, (x, 555, x + 340, 670), 18, fill="#fbfff5" if i else "#f5f8f3", outline="#7aa933" if i else BORDER, width=4 if i else 2)
            draw.text((x + 26, 582), name, fill=GREEN, font=F_H3)
            draw.text((x + 26, 622), amount, fill=INK, font=F_SMALL)
    elif scene.visual == "documents":
        rounded(draw, (870, 150, 1760, 720), 28)
        draw.text((920, 200), "Documents and extracted values", fill=INK, font=F_H2)
        for i, doc in enumerate(["Form 16", "AIS / TIS", "Form 26AS"]):
            x = 930 + i * 245
            rounded(draw, (x, 285, x + 210, 405), 18, fill="#f7faf5", outline="#a7baaa")
            draw.text((x + 30, 326), doc, fill=INK, font=F_H3)
        rounded(draw, (930, 470, 1668, 628), 18, fill="#fbfdf9")
        draw.text((962, 500), "Gross salary: Rs. 12,40,000", fill=INK, font=F_H3)
        draw.text((962, 548), "92% confidence - page 2 - Apply & confirm", fill=MUTED, font=F_SMALL)
    elif scene.visual == "blockers":
        rounded(draw, (890, 160, 1740, 708), 28)
        draw.text((940, 210), "Blockers before export", fill=INK, font=F_H2)
        for i, item in enumerate(["Missing required fields", "Ineligible ITR-1 cases", "Unresolved review items", "Unconfirmed extracted data"]):
            y = 310 + i * 72
            draw.rounded_rectangle((955, y, 999, y + 44), radius=22, fill="#ed705b")
            draw.text((970, y + 7), "!", fill="white", font=F_H3)
            draw.text((1030, y + 7), item, fill=INK, font=F_BODY)
        rounded(draw, (955, 625, 1668, 676), 12, fill=WARNING, outline=WARNING_BORDER)
        draw.text((980, 638), "Warnings stay separate from export blockers", fill=INK, font=F_SMALL)
    else:
        rounded(draw, (885, 150, 1750, 720), 30)
        draw.text((940, 200), "Review PDF + preparation JSON", fill=INK, font=F_H2)
        rounded(draw, (955, 300, 1290, 520), 20, fill="#f6faed", outline="#cdddaf")
        draw.text((990, 340), "Review PDF", fill=GREEN, font=F_H3)
        draw.text((990, 395), "Readable summary", fill=INK, font=F_SMALL)
        draw.text((990, 435), "Source-linked review", fill=INK, font=F_SMALL)
        rounded(draw, (1340, 300, 1670, 520), 20, fill=BLUE, outline="#9fc5d1")
        draw.text((1375, 340), "Prep JSON", fill=GREEN, font=F_H3)
        draw.text((1375, 395), "Official utility handoff", fill=INK, font=F_SMALL)
        draw.text((1375, 435), "Not portal login", fill=INK, font=F_SMALL)
        rounded(draw, (955, 575, 1670, 648), 16, fill=WARNING, outline=WARNING_BORDER)
        draw.text((985, 598), "Final filing remains on the official portal or utility", fill=INK, font=F_SMALL)


def render_scene(scene: Scene, index: int) -> Path:
    image = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(image, "RGBA")
    header(draw, scene)
    bullets(draw, scene)
    visual(draw, scene)
    caption(draw, scene)
    path = FRAMES / f"scene_{index:02d}.png"
    image.save(path)
    return path


def srt_time(seconds: float) -> str:
    whole = int(seconds)
    millis = int(round((seconds - whole) * 1000))
    return f"{whole // 3600:02d}:{(whole % 3600) // 60:02d}:{whole % 60:02d},{millis:03d}"


def main():
    FRAMES.mkdir(parents=True, exist_ok=True)
    SEGMENTS.mkdir(parents=True, exist_ok=True)
    total = ffprobe_duration(AUDIO_FILE)
    weights = [len(scene.caption.split()) for scene in SCENES]
    unit = total / sum(weights)
    durations = [weight * unit for weight in weights]
    durations[-1] += total - sum(durations)

    concat = DEMO / "recorded_concat.txt"
    concat_lines = []
    srt_lines = []
    cursor = 0.0

    for index, (scene, duration) in enumerate(zip(SCENES, durations)):
        frame = render_scene(scene, index)
        segment = SEGMENTS / f"segment_{index:02d}.mp4"
        run([
            "ffmpeg", "-y",
            "-loop", "1", "-t", f"{duration:.3f}", "-i", str(frame),
            "-vf", "format=yuv420p",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
            "-an", str(segment),
        ])
        concat_lines.append(f"file '{segment.as_posix()}'")
        srt_lines.extend([
            str(index + 1),
            f"{srt_time(cursor)} --> {srt_time(cursor + duration)}",
            scene.caption,
            "",
        ])
        cursor += duration

    concat.write_text("\n".join(concat_lines) + "\n", encoding="utf-8")
    SRT.write_text("\n".join(srt_lines), encoding="utf-8")
    video_only = DEMO / "recorded_video_only.mp4"
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat), "-c", "copy", str(video_only)])
    run([
        "ffmpeg", "-y",
        "-i", str(video_only), "-i", str(AUDIO_FILE),
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
        "-shortest", str(OUT),
    ])
    print(OUT)
    print(f"Duration: {ffprobe_duration(OUT):.2f} seconds")


if __name__ == "__main__":
    main()
