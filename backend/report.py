"""ReportLab Court-Ready Coroner PDF Dossier generator."""

from __future__ import annotations

from io import BytesIO
from typing import Any
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def generate_dossier_pdf(call_record: dict[str, Any]) -> bytes:
    """Generate a structured, tamper-evident PDF dossier for a logged 999 call."""
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, rightMargin=36, leftMargin=36, topMargin=36, bottomMargin=36)
    styles = getSampleStyleSheet()
    story = []

    story.append(Paragraph("<b>UK 999 CALL SEVERITY TRIAGE — CORONER & AUDIT DOSSIER</b>", styles["Title"]))
    story.append(Spacer(1, 8))
    story.append(
        Paragraph(
            f"Call ID: <b>#{call_record['id']}</b> | Timestamp (UTC): {call_record['created_at']} | "
            f"Model: {call_record['result'].get('model_version', 'N/A')}",
            styles["Normal"],
        )
    )
    story.append(Spacer(1, 12))

    res = call_record["result"]
    inp = call_record["input"]

    summary_data = [
        ["Triage Verdict", res["verdict"], "Tier / Threshold", f"{res['tier']} ({res['effective_threshold']:.4f})"],
        ["Calibrated ML Score", f"{res['ml_score']:.4f}", "Rule Escalated", "YES" if res.get("escalated_by_rule") else "NO"],
        ["Actual Outcome", call_record.get("actual_outcome") or "Pending", "Dispatcher Override", call_record.get("override_decision") or "None"],
    ]
    t_sum = Table(summary_data, colWidths=[115, 145, 115, 145])
    t_sum.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.whitesmoke),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(t_sum)
    story.append(Spacer(1, 14))

    story.append(Paragraph("<b>1. Call Parameters & Hazards</b>", styles["Heading3"]))
    call_rows = [
        ["Road Type", str(inp.get("road_type", "")), "Speed Limit", f"{inp.get('speed_limit', '')} mph"],
        ["Weather", str(inp.get("weather", "")), "Lighting", str(inp.get("light_condition", ""))],
        ["Junction", str(inp.get("junction_detail", "")), "Postcode", str(inp.get("postcode") or "N/A")],
        ["EV / Hybrid", str(bool(inp.get("ev_involved"))), "Entrapment", str(bool(inp.get("entrapment")))],
        ["VRU Involved", str(bool(inp.get("vru_involved"))), "HGV / Hazmat", str(bool(inp.get("heavy_or_hazmat")))],
    ]
    t_call = Table(call_rows, colWidths=[105, 155, 105, 155])
    t_call.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("PADDING", (0, 0), (-1, -1), 5),
    ]))
    story.append(t_call)
    story.append(Spacer(1, 12))

    story.append(Paragraph("<b>2. Dispatch & JESIP METHANE Brief</b>", styles["Heading3"]))
    methane = res.get("methane", {})
    for k, v in methane.items():
        story.append(Paragraph(f"<b>{k}:</b> {v}", styles["Normal"]))
    story.append(Spacer(1, 12))

    if res.get("invariants"):
        story.append(Paragraph("<b>3. Deterministic Safety Invariants Triggered</b>", styles["Heading3"]))
        for inv in res["invariants"]:
            story.append(Paragraph(f"• <b>[{inv['severity']}] {inv['rule']}:</b> {inv['reason']}", styles["Normal"]))
        story.append(Spacer(1, 12))

    story.append(Paragraph("<b>4. Tamper-Evident SHA-256 Audit Chain</b>", styles["Heading3"]))
    story.append(Paragraph(f"<font size=8>Input Hash: {call_record['input_hash']}</font>", styles["Normal"]))
    story.append(Paragraph(f"<font size=8>Output Hash: {call_record['output_hash']}</font>", styles["Normal"]))
    story.append(Paragraph(f"<font size=8>Prev Hash: {call_record['prev_hash']}</font>", styles["Normal"]))
    story.append(Paragraph(f"<font size=8>Chain Hash: {call_record['chain_hash']}</font>", styles["Normal"]))

    doc.build(story)
    return buf.getvalue()
