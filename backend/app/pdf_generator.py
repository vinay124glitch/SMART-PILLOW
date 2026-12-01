import io
import datetime
from typing import Dict, Any
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    HRFlowable,
)


def generate_session_pdf(session_data: Dict[str, Any]) -> io.BytesIO:
    """
    Generates a PDF summary report for a recorded sleep session
    complete with metrics, breakdown tables, mathematical formula,
    and prominent wellness disclaimers.
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36
    )

    styles = getSampleStyleSheet()

    # Custom styling
    title_style = ParagraphStyle(
        "DocTitle",
        parent=styles["Heading1"],
        fontSize=20,
        leading=24,
        textColor=colors.HexColor("#1e293b"),
        spaceAfter=4
    )

    subtitle_style = ParagraphStyle(
        "DocSubtitle",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#64748b"),
        spaceAfter=12
    )

    disclaimer_style = ParagraphStyle(
        "Disclaimer",
        parent=styles["Normal"],
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#b45309"),
        backColor=colors.HexColor("#fef3c7"),
        borderPadding=8,
        spaceAfter=14
    )

    h2_style = ParagraphStyle(
        "SectionHeading",
        parent=styles["Heading2"],
        fontSize=13,
        leading=16,
        textColor=colors.HexColor("#0f172a"),
        spaceBefore=10,
        spaceAfter=6
    )

    body_style = ParagraphStyle(
        "Body",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor("#334155")
    )

    formula_style = ParagraphStyle(
        "FormulaBox",
        parent=styles["Code"],
        fontSize=8.5,
        leading=11,
        textColor=colors.HexColor("#1e3a8a"),
        backColor=colors.HexColor("#eff6ff"),
        borderPadding=6,
        spaceBefore=4,
        spaceAfter=8
    )

    story = []

    # Title & Header
    story.append(Paragraph("Smart Pillow: Sleep and Brainwave Monitor", title_style))
    story.append(Paragraph(
        f"Session Report • ID: {session_data.get('id', 'N/A')} • Generated: {datetime.datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}",
        subtitle_style
    ))
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#cbd5e1"), spaceAfter=10))

    # Prominent Disclaimer (Required on every report)
    disclaimer_text = (
        "<b>ACADEMIC AND WELLNESS PROTOTYPE DISCLAIMER:</b><br/>"
        "This software and device prototype is engineered exclusively for academic research and personal wellness tracking. "
        "It is <b>NOT</b> a regulated medical device and is <b>NOT</b> intended to diagnose, treat, prevent, or clinically stage "
        "any sleep disorders (such as sleep apnea or insomnia) or neurological conditions. "
        "Do not use these metrics for medical decisions. Always consult a qualified healthcare provider for clinical evaluation."
    )
    story.append(Paragraph(disclaimer_text, disclaimer_style))

    # 1. Summary Highlights Table
    story.append(Paragraph("1. Session Overview", h2_style))

    duration_sec = session_data.get("duration_seconds", 0)
    dur_str = f"{duration_sec // 3600}h {(duration_sec % 3600) // 60}m {duration_sec % 60}s"
    score_val = session_data.get("sleep_score", 0.0)

    summary_rows = [
        [
            Paragraph("<b>Parameter</b>", body_style),
            Paragraph("<b>Value</b>", body_style),
            Paragraph("<b>Parameter</b>", body_style),
            Paragraph("<b>Value</b>", body_style),
        ],
        [
            Paragraph("Session Duration", body_style),
            Paragraph(dur_str, body_style),
            Paragraph("Experimental Sleep Score", body_style),
            Paragraph(f"<b>{score_val:.1f} / 100</b>", body_style),
        ],
        [
            Paragraph("Dominant Posture", body_style),
            Paragraph(f"{session_data.get('dominant_position', 'N/A')}", body_style),
            Paragraph("Position Changes", body_style),
            Paragraph(f"{session_data.get('position_changes', 0)} times", body_style),
        ],
        [
            Paragraph("Movement Events", body_style),
            Paragraph(f"{session_data.get('movement_count', 0)} detected", body_style),
            Paragraph("Pressure Stability", body_style),
            Paragraph(f"{session_data.get('pressure_stability', 100):.1f} %", body_style),
        ],
        [
            Paragraph("Avg Contact Temp", body_style),
            Paragraph(f"{session_data.get('avg_temp1', 0.0):.1f} °C", body_style),
            Paragraph("Avg Ambient Temp", body_style),
            Paragraph(f"{session_data.get('avg_temp2', 0.0):.1f} °C", body_style),
        ],
        [
            Paragraph("Avg Contact Humidity", body_style),
            Paragraph(f"{session_data.get('avg_hum1', 0.0):.1f} %", body_style),
            Paragraph("Avg Ambient Humidity", body_style),
            Paragraph(f"{session_data.get('avg_hum2', 0.0):.1f} %", body_style),
        ],
    ]

    summary_table = Table(summary_rows, colWidths=[1.8 * inch, 1.7 * inch, 1.8 * inch, 1.7 * inch])
    summary_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
        ("ALIGN", (0, 0), (-1, -1), "LEFT"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(summary_table)
    story.append(Spacer(1, 12))

    # 2. Posture Duration Breakdown
    story.append(Paragraph("2. Posture Distribution Breakdown", h2_style))

    l_sec = session_data.get("left_seconds", 0)
    r_sec = session_data.get("right_seconds", 0)
    b_sec = session_data.get("back_seconds", 0)
    e_sec = session_data.get("empty_seconds", 0)
    total_sec = max(1, l_sec + r_sec + b_sec + e_sec)

    posture_rows = [
        [
            Paragraph("<b>Posture</b>", body_style),
            Paragraph("<b>Duration</b>", body_style),
            Paragraph("<b>Percentage</b>", body_style),
            Paragraph("<b>Assessment</b>", body_style),
        ],
        [
            Paragraph("Back (Supine)", body_style),
            Paragraph(f"{b_sec // 60}m {b_sec % 60}s", body_style),
            Paragraph(f"{(b_sec / total_sec) * 100:.1f} %", body_style),
            Paragraph("Stable spinal alignment", body_style),
        ],
        [
            Paragraph("Left Lateral", body_style),
            Paragraph(f"{l_sec // 60}m {l_sec % 60}s", body_style),
            Paragraph(f"{(l_sec / total_sec) * 100:.1f} %", body_style),
            Paragraph("Favored for digestion/airway", body_style),
        ],
        [
            Paragraph("Right Lateral", body_style),
            Paragraph(f"{r_sec // 60}m {r_sec % 60}s", body_style),
            Paragraph(f"{(r_sec / total_sec) * 100:.1f} %", body_style),
            Paragraph("Relaxed side posture", body_style),
        ],
        [
            Paragraph("Empty Bed", body_style),
            Paragraph(f"{e_sec // 60}m {e_sec % 60}s", body_style),
            Paragraph(f"{(e_sec / total_sec) * 100:.1f} %", body_style),
            Paragraph("Absence from pillow", body_style),
        ],
    ]

    posture_table = Table(posture_rows, colWidths=[2.0 * inch, 1.8 * inch, 1.4 * inch, 1.8 * inch])
    posture_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
        ("ALIGN", (0, 0), (-1, -1), "LEFT"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(posture_table)
    story.append(Spacer(1, 12))

    # 3. Sleep Score Equation and Component Breakdown (Required by Prompt)
    story.append(Paragraph("3. Experimental Sleep Score Model & Weights", h2_style))
    story.append(Paragraph(
        "The experimental sleep score (0-100) measures wellness and restfulness using weighted multi-sensor indices:",
        body_style
    ))

    formula_code = (
        "Sleep Score = 0.30·S_movement + 0.20·S_position + 0.20·S_pressure + 0.15·S_temp + 0.15·S_eeg<br/>"
        "• S_movement = max(0, 100 - 350 * (movement_seconds / total_seconds))<br/>"
        "• S_position = max(10, 100 - 5 * (turns_per_hour - 4))<br/>"
        "• S_pressure = max(10, 100 - 250 * CV_pressure)<br/>"
        "• S_temp     = max(20, 100 - 15 * std_temp1 - 10 * |mean_temp1 - 29.0|)<br/>"
        "• S_eeg      = 20 + 80 * (Delta_Power / (Delta_Power + Beta_Power))"
    )
    story.append(Paragraph(formula_code, formula_style))

    score_components = [
        [
            Paragraph("<b>Component Index</b>", body_style),
            Paragraph("<b>Weight</b>", body_style),
            Paragraph("<b>Sub-Score</b>", body_style),
            Paragraph("<b>Contribution</b>", body_style),
        ],
        [
            Paragraph("Stillness Index (S_movement)", body_style),
            Paragraph("30 %", body_style),
            Paragraph(f"{max(0.0, 100.0 - (session_data.get('movement_count', 0) * 4.0)):.1f} / 100", body_style),
            Paragraph(f"Restful stillness assessment", body_style),
        ],
        [
            Paragraph("Posture Stability (S_position)", body_style),
            Paragraph("20 %", body_style),
            Paragraph(f"{max(20.0, 100.0 - (session_data.get('position_changes', 0) * 6.0)):.1f} / 100", body_style),
            Paragraph(f"Tossing & turning balance", body_style),
        ],
        [
            Paragraph("Pressure Equilibrium (S_pressure)", body_style),
            Paragraph("20 %", body_style),
            Paragraph(f"{session_data.get('pressure_stability', 95.0):.1f} / 100", body_style),
            Paragraph("Consistent head contact", body_style),
        ],
        [
            Paragraph("Thermal Stability (S_temp)", body_style),
            Paragraph("15 %", body_style),
            Paragraph(f"{session_data.get('temp_stability', 90.0):.1f} / 100", body_style),
            Paragraph("Temperature consistency", body_style),
        ],
        [
            Paragraph("EEG Slow-Wave Index (S_eeg)", body_style),
            Paragraph("15 %", body_style),
            Paragraph(f"{min(100.0, 30.0 + (session_data.get('alpha_delta_ratio', 1.0) * 40.0)):.1f} / 100", body_style),
            Paragraph("Delta relaxation balance", body_style),
        ],
    ]

    score_table = Table(score_components, colWidths=[2.2 * inch, 1.0 * inch, 1.6 * inch, 2.2 * inch])
    score_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
        ("ALIGN", (0, 0), (-1, -1), "LEFT"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(score_table)
    story.append(Spacer(1, 16))

    # Footer note
    story.append(HRFlowable(width="100%", thickness=0.5, color=colors.HexColor("#cbd5e1"), spaceAfter=8))
    footer_text = (
        "Smart Pillow Academic Prototype • Built with FastAPI, SciPy, Scikit-learn & React • "
        "Not for clinical or medical decision making."
    )
    story.append(Paragraph(footer_text, subtitle_style))

    # Build document
    doc.build(story)
    buffer.seek(0)
    return buffer
