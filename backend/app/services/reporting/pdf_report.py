"""PDF Soil Health & Crop Advisory Report Generator."""

from __future__ import annotations

import io
from datetime import datetime
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


EMERALD_DARK = colors.HexColor("#174b35")
EMERALD_SOFT = colors.HexColor("#ecfdf5")
SLATE_TEXT = colors.HexColor("#1e293b")
SLATE_MUTED = colors.HexColor("#64748b")
BORDER_GRAY = colors.HexColor("#cbd5e1")


def generate_soil_health_pdf(
    record: dict[str, Any],
    advisory: dict[str, Any],
    ml_prediction: dict[str, Any] | None = None,
    visual_analysis: dict[str, Any] | None = None,
    soil_fertility: dict[str, Any] | None = None,
    fertility_shap: dict[str, Any] | None = None,
    cnn_classification: dict[str, Any] | None = None,
) -> bytes:
    """Render a structured A4 PDF Soil Health & Crop Advisory Report."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=16 * mm,
        bottomMargin=16 * mm,
        title=f"SoilSense AI Report - {record.get('sample_code', 'Sample')}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Heading1"],
        fontSize=18,
        textColor=colors.white,
        spaceAfter=2,
    )
    subtitle_style = ParagraphStyle(
        "ReportSubtitle",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#d1fae5"),
    )
    section_style = ParagraphStyle(
        "SectionHeader",
        parent=styles["Heading2"],
        fontSize=12,
        textColor=EMERALD_DARK,
        spaceBefore=10,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "BodySmall",
        parent=styles["Normal"],
        fontSize=9,
        leading=13,
        textColor=SLATE_TEXT,
    )

    elements: list[Any] = []

    # 1. Brand Header Banner
    banner_table = Table(
        [
            [
                Paragraph("SoilSense AI - Soil Health &amp; Crop Advisory Report", title_style),
            ],
            [
                Paragraph(
                    f"Sample ID: <b>{record.get('sample_code', '—')}</b> | "
                    f"Field: <b>{record.get('farm_field') or 'Unassigned'}</b> | "
                    f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')}",
                    subtitle_style,
                )
            ],
        ],
        colWidths=[178 * mm],
    )
    banner_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), EMERALD_DARK),
                ("TOPPADDING", (0, 0), (-1, 0), 10),
                ("BOTTOMPADDING", (0, -1), (-1, -1), 10),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
            ]
        )
    )
    elements.append(banner_table)
    elements.append(Spacer(1, 8))

    # 2. Soil Health Index Summary
    shi_score = advisory.get("overall_shi", "—")
    rating = advisory.get("rating", "—")
    summary_table = Table(
        [
            [
                Paragraph("<b>Soil Health Index (Rule-Based SHI)</b>", body_style),
                Paragraph(f"<b>{shi_score} / 100</b>", body_style),
                Paragraph(f"<b>{rating}</b>", body_style),
            ]
        ],
        colWidths=[72 * mm, 36 * mm, 70 * mm],
    )
    summary_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), EMERALD_SOFT),
                ("BOX", (0, 0), (-1, -1), 0.8, EMERALD_DARK),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    elements.append(summary_table)
    elements.append(Spacer(1, 6))

    # 3. Laboratory Parameter Evaluation Table
    elements.append(Paragraph("1. Laboratory Parameter Assessment", section_style))
    params = advisory.get("parameters", {})
    param_rows = [["Parameter", "Measured Value", "Status", "Agronomic Guidance"]]
    labels = [
        ("ph", "Soil pH", ""),
        ("nitrogen", "Nitrogen (N)", " mg/kg"),
        ("phosphorus", "Phosphorus (P)", " mg/kg"),
        ("potassium", "Potassium (K)", " mg/kg"),
        ("organic_matter", "Organic Matter", "%"),
        ("moisture", "Moisture", "%"),
    ]
    for key, label, unit in labels:
        info = params.get(key, {})
        param_rows.append(
            [
                Paragraph(f"<b>{label}</b>", body_style),
                Paragraph(f"{info.get('value', record.get(key, '—'))}{unit}", body_style),
                Paragraph(str(info.get("status", "—")), body_style),
                Paragraph(str(info.get("advice", "—")), body_style),
            ]
        )

    param_table = Table(param_rows, colWidths=[34 * mm, 28 * mm, 34 * mm, 82 * mm])
    param_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), EMERALD_DARK),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 9),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER_GRAY),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(param_table)

    # 4. Fertilizer Prescription Table
    elements.append(Paragraph("2. Recommended Fertilizer Application", section_style))
    fert = advisory.get("fertilizer_recommendations", {})
    fert_rows = [
        ["Amendment / Fertilizer", "Calculated Deficit", "Recommended Dosage (kg/ha)"],
        ["Urea (46% N)", f"{fert.get('nitrogen_deficit_mg_kg', 0)} mg/kg", f"{fert.get('recommended_urea_kg_ha', 0)} kg/ha"],
        ["DAP (46% P2O5)", f"{fert.get('phosphorus_deficit_mg_kg', 0)} mg/kg", f"{fert.get('recommended_dap_kg_ha', 0)} kg/ha"],
        ["MOP (60% K2O)", f"{fert.get('potassium_deficit_mg_kg', 0)} mg/kg", f"{fert.get('recommended_mop_kg_ha', 0)} kg/ha"],
    ]
    fert_table = Table(fert_rows, colWidths=[68 * mm, 55 * mm, 55 * mm])
    fert_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0f766e")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER_GRAY),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(fert_table)

    schedule = fert.get("application_schedule") or []
    if schedule:
        elements.append(Spacer(1, 5))
        sched_rows = [["Application Stage", "Urea", "DAP", "MOP", "Timing"]]
        for st in schedule:
            sched_rows.append(
                [
                    Paragraph(str(st.get("stage", "—")), body_style),
                    Paragraph(f"{st.get('urea_kg_ha', 0)} kg/ha", body_style),
                    Paragraph(f"{st.get('dap_kg_ha', 0)} kg/ha", body_style),
                    Paragraph(f"{st.get('mop_kg_ha', 0)} kg/ha", body_style),
                    Paragraph(str(st.get("timing", "—")), body_style),
                ]
            )
        sched_table = Table(sched_rows, colWidths=[50 * mm, 22 * mm, 22 * mm, 22 * mm, 62 * mm])
        sched_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#115e59")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 8.5),
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER_GRAY),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        elements.append(sched_table)

    # 5. Crop Suitability Ranking
    elements.append(Paragraph("3. Top Suitable Crops", section_style))
    crop_rows = [["Crop", "Season", "Match", "Suitability Category", "Fertilizer Plan"]]
    for crop in advisory.get("crops", [])[:5]:
        crop_rows.append(
            [
                Paragraph(f"<b>{crop.get('name', '—')}</b>", body_style),
                Paragraph(str(crop.get("season", "—")), body_style),
                Paragraph(f"{crop.get('suitability_score', 0)}%", body_style),
                Paragraph(str(crop.get("recommendation_category", "—")), body_style),
                Paragraph(str(crop.get("fertilizer_plan", "—")), body_style),
            ]
        )
    crop_table = Table(crop_rows, colWidths=[30 * mm, 26 * mm, 18 * mm, 36 * mm, 68 * mm])
    crop_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), EMERALD_DARK),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 8.5),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER_GRAY),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(crop_table)

    # 6. ML Classifier & Computer Vision Status (kept strictly separate from rule-based SHI)
    elements.append(Paragraph("4. ML Models, TreeSHAP &amp; Visual Analysis Status", section_style))
    if soil_fertility and soil_fertility.get("available"):
        conf_pct = round((soil_fertility.get("confidence") or 0.0) * 100, 1)
        fert_txt = (
            f"<b>Soil Fertility Classifier ({soil_fertility.get('algorithm', 'HistGradientBoosting')} "
            f"v{soil_fertility.get('model_version', '1.0.0')})</b>: "
            f"{soil_fertility.get('prediction')} ({conf_pct}% confidence)."
        )
        exp_inner = (fertility_shap or {}).get("explanation") or {}
        drivers = exp_inner.get("top_drivers") or []
        if drivers:
            drv_str = ", ".join(
                f"{d['feature'].replace('_', ' ')} ({d['shap_value']:+.3f})"
                for d in drivers[:3]
            )
            fert_txt += f" <b>TreeSHAP top drivers</b>: {drv_str}."
        elements.append(Paragraph(fert_txt, body_style))
        elements.append(Spacer(1, 3))

    if cnn_classification and cnn_classification.get("available"):
        cnn_pct = round((cnn_classification.get("confidence") or 0.0) * 100, 1)
        elements.append(
            Paragraph(
                f"<b>PyTorch CNN Soil Grading ({cnn_classification.get('backbone', 'resnet18')} "
                f"v{cnn_classification.get('model_version', '1.0.0')})</b>: "
                f"{cnn_classification.get('prediction')} ({cnn_pct}% confidence).",
                body_style,
            )
        )
        elements.append(Spacer(1, 3))

    if ml_prediction:
        ml_status = ml_prediction.get("status", "UNKNOWN")
        if ml_prediction.get("available") and ml_prediction.get("predictions"):
            preds = ml_prediction["predictions"]
            ml_text = (
                f"<b>Per-Nutrient NPK Classifier (v{ml_prediction.get('model_version')})</b>: "
                f"N={preds['nitrogen_status']['classification']}, "
                f"P={preds['phosphorus_status']['classification']}, "
                f"K={preds['potassium_status']['classification']}."
            )
        else:
            ml_text = (
                f"<b>Per-Nutrient NPK Threshold Classifier Status</b>: {ml_status}. "
                "Rule-based thresholds above are advisory heuristics only."
            )
        elements.append(Paragraph(ml_text, body_style))

    if visual_analysis:
        tex = visual_analysis.get("texture", {})
        tone = visual_analysis.get("soil_tone", {})
        elements.append(Spacer(1, 4))
        elements.append(
            Paragraph(
                f"<b>OpenCV Visual Texture</b>: {tex.get('estimated_class', '—')} | "
                f"Dominant Color: {visual_analysis.get('dominant_color_hex', '—')} | "
                f"Darkness/Humus Index: {tone.get('darkness_index', '—')}% | "
                f"Illumination: {tex.get('illumination', '—')}",
                body_style,
            )
        )

    doc.build(elements)
    return buffer.getvalue()
