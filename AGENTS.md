# SEVA — Workspace Rules & Architecture Constraints

This repository implements **SEVA** (*Voice-First Welfare Navigator & Anti-Middleman Form Co-Pilot*). All contributors and AI coding agents must strictly follow these non-negotiable rules across all phases:

## 1. Keyless-First Execution
- `docker compose up` (and local `uvicorn` startup) **must boot cleanly with ZERO `.env` file or API keys**.
- Never require `WISPR_FLOW_API_KEY`, `GEMINI_API_KEY`, or any external cloud credential for core functionality.
- All optional AI/voice providers (`WISPR_FLOW_API_KEY`, `GEMINI_API_KEY`) must **gracefully degrade to keyless mode** (deterministic slot extraction, localized templates, and text/sample-scenario input) on missing keys, invalid keys, timeouts, or network errors—never crash.

## 2. Secrets & Configuration Hygiene
- **Never hardcode or commit API keys, tokens, or secrets** anywhere in source code, tests, Dockerfiles, or documentation.
- Keep `.env` untracked; only `.env.example` with empty placeholders is committed.

## 3. Ephemeral PII & Zero Persistence
- Keep all citizen PII strictly in **ephemeral RAM** with a **15-minute inactivity TTL** (`SESSION_TTL_MINUTES=15` by default).
- **Zero database PII persistence**: do not write citizen names, ages, family details, or form data to SQLite, Postgres, Redis disk snapshots, or log files.
- Support explicit immediate memory wipe via `DELETE /api/session/{session_id}`.

## 4. Privacy-Safe QR Codes & No Raw IDs
- **Never encode raw government ID numbers** (e.g., 12-digit Aadhaar numbers, PAN, voter IDs, or bank account numbers) inside QR codes, sample data, or automated tests.
- QR payloads may contain **only non-sensitive metadata**: `scheme_ids`, `audit_passed`, `missing_docs`, and `masked_summary`.

## 5. Lightweight Container & Scope Discipline
- Keep `backend/requirements.txt` minimal—**no heavy local LLM/ML weights** (no Ollama, PyTorch, or Whisper model weights).
- Do not modify `frontend/` during backend-only phases unless explicitly instructed.
