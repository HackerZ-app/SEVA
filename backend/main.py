"""SEVA FastAPI backend application."""

from __future__ import annotations

import io
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Query, Response, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from gtts import gTTS
from pydantic import BaseModel, Field

from backend.engine import SCHEMES_BY_ID, get_initial_prompt, process_turn
from backend.packet_builder import build_packet_data, build_packet_pdf
from backend.session_store import get_ttl_seconds, session_store
from backend.stt_adapter import get_capabilities, handle_stt_websocket

app = FastAPI(
    title="SEVA Backend API",
    description="Keyless-first Voice-First Welfare Navigator & Anti-Middleman Form Co-Pilot",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SessionStartRequest(BaseModel):
    language: Literal["te", "hi"] = "te"


class TurnRequest(BaseModel):
    transcript: str = Field(..., min_length=1, max_length=2000)


SAMPLE_SCENARIOS: list[dict[str, Any]] = [
    {
        "id": "te_widow_ap",
        "language": "te",
        "title": "Andhra Pradesh Widow + 2 School-Going Children (Telugu)",
        "transcript": "నేను ఆంధ్రప్రదేశ్‌లో ఉండే 45 ఏళ్ల వితంతువుని. నాకు బడికి వెళ్లే 2 పిల్లలు ఉన్నారు మరియు తెల్ల రేషన్ కార్డు ఉంది.",
        "transcript_en": "I am a 45-year-old widow living in Andhra Pradesh. I have 2 school-going children and a white ration card.",
    },
    {
        "id": "hi_widow_bpl",
        "language": "hi",
        "title": "Widow with BPL Ration Card (Hindi)",
        "transcript": "मेरी उम्र 48 साल है, मैं विधवा हूँ और मेरे पास बीपीएल राशन कार्ड है।",
        "transcript_en": "My age is 48 years, I am a widow and I have a BPL ration card.",
    },
    {
        "id": "hi_farmer_kisan",
        "language": "hi",
        "title": "Small Farmer Seeking PM-KISAN & Health Cover (Hindi)",
        "transcript": "मैं 35 साल का किसान हूँ और मेरे पास बीपीएल राशन कार्ड है।",
        "transcript_en": "I am a 35-year-old farmer and I have a BPL ration card.",
    },
]


@app.get("/api/health")
def health() -> dict[str, Any]:
    """Health check endpoint."""
    return {
        "status": "ok",
        "service": "seva-backend",
        "session_ttl_minutes": get_ttl_seconds() // 60,
        "active_sessions": session_store.active_count(),
    }


@app.get("/api/capabilities")
def capabilities() -> dict[str, Any]:
    """Report active vs keyless_fallback provider capabilities."""
    return get_capabilities()


@app.get("/api/samples")
def samples() -> dict[str, Any]:
    """Return realistic Telugu and Hindi sample voice scenarios."""
    return {"samples": SAMPLE_SCENARIOS}


@app.get("/api/tts")
def text_to_speech(
    text: str = Query(..., min_length=1, max_length=1000),
    lang: str = Query("te", min_length=2, max_length=10),
) -> Response:
    """Generate MP3 speech fallback when browser lacks native te-IN/hi-IN TTS voices."""
    short_lang = lang.strip().lower()[:2]
    if short_lang not in ("te", "hi"):
        raise HTTPException(status_code=422, detail="Unsupported language; use 'te' or 'hi'")
    try:
        buf = io.BytesIO()
        gTTS(text=text, lang=short_lang).write_to_fp(buf)
        return Response(
            content=buf.getvalue(),
            media_type="audio/mpeg",
            headers={"Cache-Control": "public, max-age=86400"},
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"TTS synthesis unavailable: {exc}",
        ) from exc


@app.post("/api/session/start")
def start_session(req: SessionStartRequest) -> dict[str, Any]:
    """Start a new ephemeral RAM session locked to Telugu or Hindi."""
    session = session_store.create_session(language=req.language)
    prompt = get_initial_prompt(session.language)
    return {
        "session_id": session.session_id,
        "language": session.language,
        "stage": session.stage,
        **prompt,
    }


@app.post("/api/session/{session_id}/turn")
def session_turn(session_id: str, req: TurnRequest) -> dict[str, Any]:
    """Process one conversational turn (from mic transcript or sample scenario)."""
    session = session_store.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found or expired")
    return process_turn(session, req.transcript)


@app.get("/api/session/{session_id}/packet")
def get_packet_json(session_id: str) -> dict[str, Any]:
    """Return JSON Action Packet (fee badge, checklist, links, base64 QR PNG)."""
    session = session_store.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found or expired")
    return build_packet_data(session, SCHEMES_BY_ID)


@app.get("/api/session/{session_id}/packet/pdf")
def get_packet_pdf(session_id: str) -> Response:
    """Generate and return offline PDF Action Packet."""
    session = session_store.get_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Session not found or expired")
    try:
        pdf_bytes = build_packet_pdf(session, SCHEMES_BY_ID)
    except OSError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"PDF rendering requires WeasyPrint native libraries (available in Docker): {exc}",
        ) from exc

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="seva-action-packet-{session_id[:8]}.pdf"'
        },
    )


@app.delete("/api/session/{session_id}")
def delete_session(session_id: str) -> dict[str, Any]:
    """Immediately wipe citizen session data from RAM."""
    deleted = session_store.delete_session(session_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Session not found or already wiped")
    return {"status": "wiped", "session_id": session_id}


@app.websocket("/api/stt/ws")
async def stt_websocket(websocket: WebSocket) -> None:
    """WebSocket STT endpoint for Wispr Flow or keyless fallback."""
    await handle_stt_websocket(websocket)