"""Ephemeral in-memory RAM session store with inactivity TTL and explicit wipe."""

from __future__ import annotations

import os
import threading
import time
import uuid
from dataclasses import dataclass, field
from typing import Any


def get_ttl_seconds() -> int:
    """Return configured session inactivity TTL in seconds (default 15 minutes)."""
    try:
        minutes = int(os.getenv("SESSION_TTL_MINUTES", "15"))
    except ValueError:
        minutes = 15
    return max(1, minutes) * 60


@dataclass
class SessionData:
    """In-memory citizen session state (never persisted to disk or DB)."""

    session_id: str
    language: str = "te"
    stage: str = "intake"
    slots: dict[str, Any] = field(default_factory=dict)
    matched_scheme_ids: list[str] = field(default_factory=list)
    audit_status: dict[str, Any] = field(
        default_factory=lambda: {
            "passed": True,
            "warnings": [],
            "missing_docs": [],
            "confirmed": False,
        }
    )
    form_mirror: dict[str, Any] = field(default_factory=dict)
    history: list[dict[str, str]] = field(default_factory=list)
    created_at: float = field(default_factory=time.time)
    last_accessed: float = field(default_factory=time.time)


class EphemeralSessionStore:
    """Thread-safe RAM-only session store with automatic TTL eviction."""

    def __init__(self, ttl_seconds: int | None = None) -> None:
        self._sessions: dict[str, SessionData] = {}
        self._lock = threading.Lock()
        self._ttl_seconds = ttl_seconds

    @property
    def ttl_seconds(self) -> int:
        return self._ttl_seconds if self._ttl_seconds is not None else get_ttl_seconds()

    def cleanup_expired(self, now: float | None = None) -> int:
        """Purge all sessions that exceeded the inactivity TTL."""
        current = now if now is not None else time.time()
        ttl = self.ttl_seconds
        with self._lock:
            expired_ids = [
                sid
                for sid, sess in self._sessions.items()
                if (current - sess.last_accessed) > ttl
            ]
            for sid in expired_ids:
                del self._sessions[sid]
            return len(expired_ids)

    def create_session(self, language: str = "te") -> SessionData:
        """Create a new ephemeral session in RAM."""
        self.cleanup_expired()
        lang = language if language in ("te", "hi") else "te"
        now = time.time()
        session = SessionData(
            session_id=str(uuid.uuid4()),
            language=lang,
            created_at=now,
            last_accessed=now,
        )
        with self._lock:
            self._sessions[session.session_id] = session
        return session

    def get_session(self, session_id: str) -> SessionData | None:
        """Retrieve a session if present and not expired, refreshing last_accessed."""
        self.cleanup_expired()
        with self._lock:
            session = self._sessions.get(session_id)
            if session is None:
                return None
            session.last_accessed = time.time()
            return session

    def delete_session(self, session_id: str) -> bool:
        """Explicitly wipe a session from RAM immediately."""
        with self._lock:
            if session_id in self._sessions:
                del self._sessions[session_id]
                return True
            return False

    def active_count(self) -> int:
        """Return count of active non-expired sessions."""
        self.cleanup_expired()
        with self._lock:
            return len(self._sessions)


session_store = EphemeralSessionStore()
