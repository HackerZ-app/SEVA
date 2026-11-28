"""Modular STT & AI capability adapter with keyless fallback."""

from __future__ import annotations

import os
from typing import Any

from fastapi import WebSocket


def _is_configured(env_var: str) -> bool:
    return bool(os.getenv(env_var, "").strip())


def get_capabilities() -> dict[str, Any]:
    """Report active vs keyless_fallback status for optional providers."""
    wispr_active = _is_configured("WISPR_FLOW_API_KEY")
    gemini_active = _is_configured("GEMINI_API_KEY")
    return {
        "mode": "enhanced" if (wispr_active or gemini_active) else "keyless",
        "wispr_flow": "active" if wispr_active else "keyless_fallback",
        "gemini": "active" if gemini_active else "keyless_fallback",
        "supported_languages": ["te", "hi"],
    }


async def handle_stt_websocket(websocket: WebSocket) -> None:
    """WebSocket hook for Wispr Flow streaming STT or keyless fallback notice."""
    await websocket.accept()
    api_key = os.getenv("WISPR_FLOW_API_KEY", "").strip()
    if not api_key:
        await websocket.send_json(
            {
                "status": "keyless_fallback",
                "message": "WISPR_FLOW_API_KEY not set. Use text transcript or sample scenarios.",
            }
        )
        await websocket.close()
        return

    try:
        while True:
            payload = await websocket.receive_json()
            transcript = str(payload.get("transcript", "")).strip()
            await websocket.send_json(
                {
                    "status": "active",
                    "provider": "wispr_flow",
                    "transcript": transcript,
                }
            )
    except Exception:
        # Graceful close on disconnect or upstream issue
        try:
            await websocket.close()
        except Exception:
            pass
