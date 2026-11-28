"""End-to-end tests for SEVA keyless-first FastAPI backend."""

from __future__ import annotations

import json
import os
import re
import time

import pytest
from fastapi.testclient import TestClient

from backend.main import app
from backend.packet_builder import render_packet_html
from backend.session_store import EphemeralSessionStore

client = TestClient(app)


def _weasyprint_available() -> bool:
    try:
        from weasyprint import HTML  # noqa: F401

        return True
    except OSError:
        return False


def test_keyless_startup_health_and_capabilities(monkeypatch: pytest.MonkeyPatch) -> None:
    """Backend boots cleanly with no .env or API keys and reports keyless_fallback."""
    monkeypatch.delenv("WISPR_FLOW_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    health_resp = client.get("/api/health")
    assert health_resp.status_code == 200
    assert health_resp.json()["status"] == "ok"

    cap_resp = client.get("/api/capabilities")
    assert cap_resp.status_code == 200
    caps = cap_resp.json()
    assert caps["mode"] == "keyless"
    assert caps["wispr_flow"] == "keyless_fallback"
    assert caps["gemini"] == "keyless_fallback"

    samples_resp = client.get("/api/samples")
    assert samples_resp.status_code == 200
    assert len(samples_resp.json()["samples"]) == 3


def test_telugu_widow_ap_end_to_end_flow(monkeypatch: pytest.MonkeyPatch) -> None:
    """Full Telugu flow: 45-year-old AP widow with 2 school children -> PDF & privacy-safe QR."""
    monkeypatch.delenv("WISPR_FLOW_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    # 1. Language Lock (Telugu)
    start_resp = client.post("/api/session/start", json={"language": "te"})
    assert start_resp.status_code == 200
    start_data = start_resp.json()
    session_id = start_data["session_id"]
    assert start_data["language"] == "te"
    assert start_data["stage"] == "intake"

    # 2. Conversational Intake (Telugu)
    turn1 = client.post(
        f"/api/session/{session_id}/turn",
        json={
            "transcript": "నేను ఆంధ్రప్రదేశ్‌లో ఉండే 45 ఏళ్ల వితంతువుని. నాకు బడికి వెళ్లే 2 పిల్లలు ఉన్నారు మరియు తెల్ల రేషన్ కార్డు ఉంది."
        },
    )
    assert turn1.status_code == 200
    d1 = turn1.json()
    assert d1["stage"] == "doc_audit"
    matched_ids = {s["id"] for s in d1["matched_schemes"]}
    assert "nsap_ignwps" in matched_ids
    assert "ap_talliki_vandanam" in matched_ids
    assert len(d1["audit_status"]["warnings"]) > 0

    # 3. Rejection-Proof Document Audit Confirmation
    turn2 = client.post(
        f"/api/session/{session_id}/turn",
        json={"transcript": "అన్నీ ఉన్నాయి, సరే"},
    )
    assert turn2.status_code == 200
    d2 = turn2.json()
    assert d2["stage"] == "form_mirror"
    assert d2["form_mirror"]["applicant_age"] == 45
    assert d2["form_mirror"]["state"] == "Andhra Pradesh"
    assert d2["form_mirror"]["school_going_children"] == 2

    # 4. Live Form Mirror Confirmation
    turn3 = client.post(
        f"/api/session/{session_id}/turn",
        json={"transcript": "నిర్ధారించు"},
    )
    assert turn3.status_code == 200
    d3 = turn3.json()
    assert d3["stage"] == "ready_for_packet"

    # 5. JSON Packet Preview & Privacy-Safe QR Payload Check
    pkt_resp = client.get(f"/api/session/{session_id}/packet")
    assert pkt_resp.status_code == 200
    pkt = pkt_resp.json()
    assert pkt["fee_transparency_badge"]["self_service_fee"] == "₹0"
    assert len(pkt["qr_code_base64"]) > 100

    qr_payload = pkt["qr_payload"]
    assert set(qr_payload.keys()) == {
        "scheme_ids",
        "audit_passed",
        "missing_docs",
        "masked_summary",
    }
    assert "nsap_ignwps" in qr_payload["scheme_ids"]
    assert "ap_talliki_vandanam" in qr_payload["scheme_ids"]
    assert not re.search(r"\b\d{12}\b", json.dumps(qr_payload))

    # Render HTML check (always works cross-platform)
    html_out = render_packet_html(pkt)
    assert "Noto Sans Telugu" in html_out
    assert "nsap.nic.in" in html_out

    # 6. Offline PDF Download
    if os.name != "nt" or _weasyprint_available():
        pdf_resp = client.get(f"/api/session/{session_id}/packet/pdf")
        assert pdf_resp.status_code == 200
        assert pdf_resp.headers["content-type"] == "application/pdf"
        assert pdf_resp.content.startswith(b"%PDF-")
    else:
        # On Windows without GTK3-Runtime, endpoint returns 503 gracefully instead of crashing
        pdf_resp = client.get(f"/api/session/{session_id}/packet/pdf")
        assert pdf_resp.status_code in (200, 503)


def test_session_wipe_and_ttl_expiry() -> None:
    """Verify explicit DELETE wipe and automatic 15-minute TTL eviction."""
    start_resp = client.post("/api/session/start", json={"language": "hi"})
    assert start_resp.status_code == 200
    session_id = start_resp.json()["session_id"]

    del_resp = client.delete(f"/api/session/{session_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["status"] == "wiped"

    after_del = client.get(f"/api/session/{session_id}/packet")
    assert after_del.status_code == 404

    # Unit test TTL expiration
    store = EphemeralSessionStore(ttl_seconds=1)
    sess = store.create_session("hi")
    assert store.active_count() == 1
    sess.last_accessed = time.time() - 5
    assert store.get_session(sess.session_id) is None
    assert store.active_count() == 0
