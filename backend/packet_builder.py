"""Offline Action Packet (JSON + WeasyPrint PDF + privacy-safe QR code) builder."""

from __future__ import annotations

import base64
import html
import json
from io import BytesIO
from typing import Any

import qrcode

from backend.session_store import SessionData


def _age_group(age: int | None) -> str:
    if age is None:
        return "unspecified"
    if age < 40:
        return "18-39"
    if age < 60:
        return "40-59"
    return "60+"


def build_qr_payload(session: SessionData, matched_schemes: list[dict[str, Any]]) -> dict[str, Any]:
    """Build privacy-safe QR metadata payload (zero raw government ID numbers)."""
    return {
        "scheme_ids": [s["id"] for s in matched_schemes],
        "audit_passed": bool(session.audit_status.get("passed", True)),
        "missing_docs": list(session.audit_status.get("missing_docs", [])),
        "masked_summary": {
            "language": session.language,
            "state": session.slots.get("state", "unspecified"),
            "age_group": _age_group(session.slots.get("age")),
            "children_count": session.slots.get("school_going_children", 0),
        },
    }


def generate_qr_base64(payload: dict[str, Any]) -> str:
    """Encode privacy-safe JSON payload into a base64 PNG QR code."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=6,
        border=2,
    )
    qr.add_data(json.dumps(payload, separators=(",", ":"), ensure_ascii=False))
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    buf = BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


def build_packet_data(
    session: SessionData, schemes_by_id: dict[str, dict[str, Any]]
) -> dict[str, Any]:
    """Assemble structured JSON Action Packet for UI preview and PDF rendering."""
    matched_schemes = [
        schemes_by_id[sid] for sid in session.matched_scheme_ids if sid in schemes_by_id
    ]
    qr_payload = build_qr_payload(session, matched_schemes)
    qr_base64 = generate_qr_base64(qr_payload)

    checklist: list[dict[str, Any]] = []
    seen_doc_ids: set[str] = set()
    missing_set = set(session.audit_status.get("missing_docs", []))
    for scheme in matched_schemes:
        for doc in scheme["required_documents"]:
            if doc["id"] not in seen_doc_ids:
                seen_doc_ids.add(doc["id"])
                checklist.append(
                    {
                        "id": doc["id"],
                        "label_en": doc["label_en"],
                        "label_te": doc["label_te"],
                        "label_hi": doc["label_hi"],
                        "status": "missing" if doc["id"] in missing_set else "ready",
                    }
                )

    return {
        "session_id": session.session_id,
        "language": session.language,
        "stage": session.stage,
        "fee_transparency_badge": {
            "self_service_fee": "₹0",
            "label_en": "Official Self-Service Fee: ₹0 (Zero Middleman Commission)",
            "label_te": "అధికారిక స్వయం-సేవ రుసుము: ₹0 (దళారులకు డబ్బు ఇవ్వకండి)",
            "label_hi": "आधिकारिक स्व-सेवा शुल्क: ₹0 (बिचौलियों को अतिरिक्त पैसे न दें)",
        },
        "matched_schemes": [
            {
                "id": s["id"],
                "level": s["level"],
                "name_en": s["name_en"],
                "name_te": s["name_te"],
                "name_hi": s["name_hi"],
                "official_portal_url": s["official_portal_url"],
                "self_service_fee": s["self_service_fee"],
                "csc_capped_fee_note": s["csc_capped_fee_note"],
            }
            for s in matched_schemes
        ],
        "document_checklist": checklist,
        "rejection_warnings": session.audit_status.get("warnings", []),
        "form_mirror": session.form_mirror,
        "qr_payload": qr_payload,
        "qr_code_base64": qr_base64,
    }


def render_packet_html(packet: dict[str, Any]) -> str:
    """Render HTML for WeasyPrint PDF generation with Noto Telugu & Devanagari fonts."""
    lang = packet["language"]
    badge = packet["fee_transparency_badge"]
    badge_local = badge["label_te"] if lang == "te" else badge["label_hi"]

    scheme_rows = "".join(
        f"""
        <div class="card">
          <h3>{html.escape(s['name_en'])}</h3>
          <p class="local">{html.escape(s['name_te'] if lang == 'te' else s['name_hi'])}</p>
          <p><strong>Official Portal:</strong> <a href="{html.escape(s['official_portal_url'])}">{html.escape(s['official_portal_url'])}</a></p>
          <p class="fee-note">{html.escape(s['csc_capped_fee_note'])}</p>
        </div>
        """
        for s in packet["matched_schemes"]
    )

    doc_rows = "".join(
        f"<li><strong>[{html.escape(d['status'].upper())}]</strong> {html.escape(d['label_en'])} — {html.escape(d['label_te'] if lang == 'te' else d['label_hi'])}</li>"
        for d in packet["document_checklist"]
    )

    warn_rows = "".join(
        f"<li><strong>{html.escape(w['title_en'])}</strong> ({html.escape(w['title_te'] if lang == 'te' else w['title_hi'])})<br/><em>Fix:</em> {html.escape(w['fix_en'])}</li>"
        for w in packet["rejection_warnings"]
    )

    mirror_rows = "".join(
        f"<tr><td>{html.escape(str(k))}</td><td>{html.escape(str(v))}</td></tr>"
        for k, v in packet["form_mirror"].items()
    )

    return f"""<!DOCTYPE html>
<html lang="{html.escape(lang)}">
<head>
<meta charset="utf-8" />
<title>SEVA Action Packet</title>
<style>
  @page {{ size: A4; margin: 16mm; }}
  body {{
    font-family: 'Noto Sans Telugu', 'Noto Sans Devanagari', 'Noto Sans', sans-serif;
    color: #1a202c;
    font-size: 11pt;
    line-height: 1.45;
  }}
  .header {{
    border-bottom: 2px solid #0f766e;
    padding-bottom: 8px;
    margin-bottom: 12px;
  }}
  .badge {{
    background: #ecfdf5;
    border: 1.5px solid #059669;
    border-radius: 6px;
    padding: 10px;
    margin-bottom: 14px;
    color: #065f46;
  }}
  .card {{
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    padding: 10px;
    margin-bottom: 10px;
  }}
  .local {{ color: #0f766e; font-weight: 600; }}
  .fee-note {{ font-size: 9.5pt; color: #475569; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 8px; }}
  td {{ border: 1px solid #cbd5e1; padding: 6px 8px; font-size: 10pt; }}
  .qr-box {{ margin-top: 14px; text-align: center; border-top: 1px dashed #94a3b8; padding-top: 10px; }}
</style>
</head>
<body>
  <div class="header">
    <h1>SEVA — Citizen Welfare Action Packet</h1>
    <p>Anti-Middleman Self-Service &amp; Document Readiness Summary</p>
  </div>
  <div class="badge">
    <strong>{html.escape(badge['label_en'])}</strong><br/>
    <span>{html.escape(badge_local)}</span>
  </div>
  <h2>Matched Welfare Schemes</h2>
  {scheme_rows or '<p>No schemes matched yet.</p>'}
  <h2>Rejection-Proof Document Checklist</h2>
  <ul>{doc_rows}</ul>
  <h2>Common Rejection Checks</h2>
  <ul>{warn_rows}</ul>
  <h2>Live Form Mirror Summary</h2>
  <table>{mirror_rows}</table>
  <div class="qr-box">
    <p><strong>Privacy-Safe Verification QR (No Raw ID Numbers)</strong></p>
    <img src="data:image/png;base64,{packet['qr_code_base64']}" width="150" height="150" alt="Privacy-Safe QR" />
  </div>
</body>
</html>"""


def build_packet_pdf(
    session: SessionData, schemes_by_id: dict[str, dict[str, Any]]
) -> bytes:
    """Generate offline PDF bytes using lazy-imported WeasyPrint."""
    # Lazy import so non-PDF endpoints and Windows hosts without GTK3-Runtime don't crash on import
    from weasyprint import HTML

    packet = build_packet_data(session, schemes_by_id)
    html_str = render_packet_html(packet)
    return HTML(string=html_str).write_pdf()
