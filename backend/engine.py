"""Deterministic welfare navigation state machine with optional Gemini upgrade."""

from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Any

import httpx

from backend.session_store import SessionData

SCHEMES_PATH = Path(__file__).resolve().parent / "schemes.json"

with SCHEMES_PATH.open("r", encoding="utf-8") as f:
    SCHEMES_LIST: list[dict[str, Any]] = json.load(f)

SCHEMES_BY_ID: dict[str, dict[str, Any]] = {s["id"]: s for s in SCHEMES_LIST}

STAGE_ORDER = ["intake", "doc_audit", "form_mirror", "ready_for_packet"]

PROMPTS = {
    "intake": {
        "te": "నమస్కారం! మీ వయస్సు, రాష్ట్రం, కుటుంబ పరిస్థితి (ఉదాహరణకు వితంతువు, రైతు, బడికి వెళ్లే పిల్లలు) మరియు రేషన్ కార్డు వివరాలు చెప్పండి.",
        "hi": "नमस्ते! कृपया अपनी उम्र, राज्य, परिवार की स्थिति (जैसे विधवा, किसान, स्कूल जाने वाले बच्चे) और राशन कार्ड की जानकारी बताएं।",
        "en": "Hello! Please share your age, state, household details (e.g., widow, farmer, school-going children), and ration card type.",
    },
    "intake_followup": {
        "te": "మీకు సరిపోయే పథకాలను గుర్తించడానికి దయచేసి మీ రాష్ట్రం మరియు వయస్సు లేదా కుటుంబ వివరాలను చెప్పండి.",
        "hi": "सही योजनाएं खोजने के लिए कृपया अपना राज्य और उम्र या परिवार की जानकारी बताएं।",
        "en": "Please share your state and age or household details so I can match eligible schemes.",
    },
    "doc_audit": {
        "te": "మీకు అర్హత ఉన్న పథకాలు గుర్తించబడ్డాయి! దయచేసి కింది పత్రాల జాబితాను మరియు సాధారణ తిరస్కరణ హెచ్చరికలను తనిఖీ చేసి, అన్నీ సిద్ధంగా ఉన్నాయో లేదో చెప్పండి.",
        "hi": "आपके लिए उपयुक्त योजनाएं मिल गई हैं! कृपया नीचे दिए गए दस्तावेज़ और अस्वीकृति जांच पढ़ें और बताएं कि क्या सभी कागजात तैयार हैं।",
        "en": "Eligible schemes matched! Review the document checklist and common rejection warnings below, and confirm if your documents are ready (or mention any missing/mismatched doc).",
    },
    "form_mirror": {
        "te": "లైవ్ ఫారమ్ మిర్రర్ సిద్ధంగా ఉంది. దయచేసి వివరాలను తనిఖీ చేసి 'సరే / నిర్ధారించు' అని చెప్పండి.",
        "hi": "लाइव फॉर्म मिरर तैयार है। कृपया विवरण जांचें और 'ठीक है / कन्फर्म' बोलें।",
        "en": "Live Form Mirror is ready. Please review the pre-filled fields below and say 'confirm' to generate your Action Packet.",
    },
    "ready_for_packet": {
        "te": "మీ ఆఫ్‌లైన్ PDF మరియు ప్రైవసీ-సేఫ్ QR యాక్షన్ ప్యాకెట్ సిద్ధంగా ఉంది!",
        "hi": "आपका ऑफलाइन PDF और प्राइवेसी-सेफ QR एक्शन पैकेट तैयार है!",
        "en": "Your offline PDF & privacy-safe QR Action Packet is ready to download!",
    },
}


def _contains_any(text_lower: str, keywords: tuple[str, ...]) -> bool:
    return any(kw in text_lower for kw in keywords)


def extract_slots_deterministic(text: str, existing_slots: dict[str, Any]) -> dict[str, Any]:
    """Extract structured citizen slots from English, Telugu, Hindi, or code-mixed text."""
    slots = dict(existing_slots)
    # Strip any accidental 12-digit numbers so raw ID numbers are never retained
    cleaned = re.sub(r"\b\d{12}\b", " ", text)
    lower = cleaned.lower()

    # School-going children count
    child_match = re.search(
        r"(\d+)\s*(?:school[\s-]*going\s*)?(?:children|kids|child|pillalu|బడికి వెళ్లే|పిల్లలు|बच्चे|बच्चों|स्कूल)",
        lower,
    )
    if child_match:
        slots["school_going_children"] = int(child_match.group(1))
    elif _contains_any(lower, ("ఇద్దరు పిల్లలు", "दो बच्चे", "two children", "2 kids")):
        slots["school_going_children"] = 2
    elif _contains_any(lower, ("ఒక పిల్ల", "एक बच्चा", "one child")):
        slots["school_going_children"] = 1

    # Age extraction (avoid matching child count)
    age_match = re.search(
        r"(?:age|వయస్సు|ఏళ్ళు|ఏండ్లు|ఉమ్ర|उम्र)?\s*(\d{2})\s*(?:years?|yrs?|y/o|ఏళ్ళు|ఏండ్లు|సంవత్సరాలు|సంవత్సరాల|साल|वर्ष)?",
        lower,
    )
    if age_match:
        candidate = int(age_match.group(1))
        if 18 <= candidate <= 110:
            slots["age"] = candidate

    # State
    if _contains_any(lower, ("andhra pradesh", "andhra", "ఆంధ్రప్రదేశ్", "ఆంధ్ర", "आंध्र प्रदेश", "आंध्र")) or re.search(
        r"\bap\b", lower
    ):
        slots["state"] = "Andhra Pradesh"
    elif _contains_any(lower, ("telangana", "తెలంగాణ", "तेलंगाना")):
        slots["state"] = "Telangana"
    elif _contains_any(lower, ("uttar pradesh", "उत्तर प्रदेश")):
        slots["state"] = "Uttar Pradesh"

    # Marital status & gender
    if _contains_any(lower, ("widow", "వితంతువు", "vitanthuvu", "विधवा", "vidhava", "భర్త చనిపో")):
        slots["marital_status"] = "widow"
        slots["gender"] = "female"
    elif _contains_any(lower, ("female", "woman", "mother", "mahila", "మహిళ", "తల్లి", "महिला", "औरत", "माँ")):
        slots["gender"] = "female"
    elif _contains_any(lower, ("male", "man", "పురుషుడు", "पुरुष")):
        slots.setdefault("gender", "male")

    # Occupation
    if _contains_any(lower, ("farmer", "agriculture", "kisan", "raitu", "రైతు", "వ్యవసాయం", "किसान", "खेती")):
        slots["occupation"] = "farmer"

    # Ration card type
    if _contains_any(
        lower,
        ("bpl", "white ration", "white card", "rice card", "aay", "తెల్ల రేషన్", "రైస్ కార్డు", "రేషన్ కార్డు", "बीपीएल", "राशन कार्ड", "अंत्योदय"),
    ):
        slots["ration_card_type"] = "bpl"
    elif "apl" in lower:
        slots["ration_card_type"] = "apl"

    return slots


def _extract_slots_gemini(text: str, existing_slots: dict[str, Any]) -> dict[str, Any] | None:
    """Optionally enrich slot extraction via Gemini API; return None on any failure."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    prompt = (
        "Extract JSON with optional keys: age (int), state (string), gender ('female'|'male'), "
        "marital_status ('widow'|'married'|'single'), occupation (string), "
        "school_going_children (int), ration_card_type ('bpl'|'apl'). "
        "Return ONLY valid JSON. Never include any 12-digit ID numbers.\n"
        f"Utterance: {text}"
    )
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-1.5-flash:generateContent?key={api_key}"
    )
    try:
        resp = httpx.post(
            url,
            json={"contents": [{"parts": [{"text": prompt}]}]},
            timeout=5.0,
        )
        resp.raise_for_status()
        data = resp.json()
        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        raw_text = re.sub(r"^```json\s*|\s*```$", "", raw_text.strip())
        parsed = json.loads(raw_text)
        if not isinstance(parsed, dict):
            return None
        merged = dict(existing_slots)
        for k in (
            "age",
            "state",
            "gender",
            "marital_status",
            "occupation",
            "school_going_children",
            "ration_card_type",
        ):
            if parsed.get(k) is not None:
                merged[k] = parsed[k]
        return merged
    except Exception:
        return None


def extract_slots(text: str, existing_slots: dict[str, Any]) -> dict[str, Any]:
    """Extract slots using deterministic rules, optionally upgraded by Gemini."""
    det = extract_slots_deterministic(text, existing_slots)
    gem = _extract_slots_gemini(text, det)
    return gem if gem is not None else det


def match_schemes(slots: dict[str, Any]) -> list[dict[str, Any]]:
    """Deterministically match eligible schemes from schemes.json."""
    matched: list[dict[str, Any]] = []
    for scheme in SCHEMES_LIST:
        rules = scheme["eligibility_rules"]
        eligible = True

        if "gender" in rules:
            if slots.get("gender") not in rules["gender"]:
                eligible = False

        if "marital_status" in rules:
            if slots.get("marital_status") not in rules["marital_status"]:
                eligible = False

        if "min_age" in rules:
            age = slots.get("age")
            if age is None or age < rules["min_age"]:
                eligible = False

        if "max_age" in rules:
            age = slots.get("age")
            if age is None or age > rules["max_age"]:
                eligible = False

        if "state" in rules:
            state = (slots.get("state") or "").lower()
            if state not in rules["state"]:
                eligible = False

        if "occupation" in rules:
            if slots.get("occupation") not in rules["occupation"]:
                eligible = False

        if "min_school_children" in rules:
            children = slots.get("school_going_children")
            if children is None or children < rules["min_school_children"]:
                eligible = False

        if "ration_card_type" in rules:
            rc = slots.get("ration_card_type")
            # Only disqualify if user explicitly stated non-BPL (e.g. 'apl');
            # if not yet provided, keep matched and flag ration card in doc audit.
            if rc is not None and rc.lower() not in rules["ration_card_type"]:
                eligible = False

        if eligible:
            matched.append(scheme)

    return matched


def _build_audit_status(
    matched_schemes: list[dict[str, Any]], user_text: str, existing_audit: dict[str, Any]
) -> dict[str, Any]:
    lower = user_text.lower()
    warnings: list[dict[str, str]] = []
    seen_codes: set[str] = set()
    for scheme in matched_schemes:
        for chk in scheme["common_rejection_checks"]:
            key = f"{scheme['id']}:{chk['code']}"
            if key not in seen_codes:
                seen_codes.add(key)
                warnings.append({"scheme_id": scheme["id"], **chk})

    missing_docs: list[str] = list(existing_audit.get("missing_docs", []))
    if _contains_any(lower, ("no death cert", "missing death", "మరణ ధృవీకరణ పత్రం లేదు", "मृत्यु प्रमाण पत्र नहीं")):
        if "husband_death_cert" not in missing_docs:
            missing_docs.append("husband_death_cert")
    if _contains_any(lower, ("dormant", "inactive bank", "నిష్క్రియ", "निष्क्रिय")):
        if "active_bank_dbt" not in missing_docs:
            missing_docs.append("active_bank_dbt")
    if _contains_any(lower, ("spelling mismatch", "name mismatch", "పేరు తేడా", "नाम में अंतर")):
        if "name_spelling_alignment" not in missing_docs:
            missing_docs.append("name_spelling_alignment")

    confirmed = _contains_any(
        lower,
        (
            "ready",
            "confirm",
            "ok",
            "yes",
            "proceed",
            "next",
            "all good",
            "అన్నీ ఉన్నాయి",
            "సిద్ధం",
            "సరే",
            "తరువాత",
            "तैयार",
            "ठीक",
            "हाँ",
            "आगे",
        ),
    )

    return {
        "passed": len(missing_docs) == 0,
        "warnings": warnings,
        "missing_docs": missing_docs,
        "confirmed": confirmed or existing_audit.get("confirmed", False),
    }


def _build_form_mirror(session: SessionData, matched_schemes: list[dict[str, Any]]) -> dict[str, Any]:
    slots = session.slots
    return {
        "applicant_age": slots.get("age"),
        "state": slots.get("state"),
        "gender": slots.get("gender"),
        "marital_status": slots.get("marital_status"),
        "occupation": slots.get("occupation"),
        "school_going_children": slots.get("school_going_children", 0),
        "ration_card_category": (slots.get("ration_card_type") or "BPL / White (to verify)").upper(),
        "selected_schemes": [s["name_en"] for s in matched_schemes],
        "bank_dbt_status": "Verified Active" if session.audit_status.get("passed", True) else "Action Needed",
        "self_service_fee": "₹0",
    }


def _format_prompt(key: str, lang: str) -> dict[str, str]:
    entry = PROMPTS[key]
    return {
        "prompt_local": entry.get(lang, entry["te"]),
        "prompt_en": entry["en"],
    }


def get_initial_prompt(language: str) -> dict[str, str]:
    """Return localized greeting prompt for session start."""
    return _format_prompt("intake", language)


def process_turn(session: SessionData, transcript: str) -> dict[str, Any]:
    """Advance the deterministic state machine for a single user turn."""
    session.history.append({"role": "user", "text": transcript})
    session.slots = extract_slots(transcript, session.slots)
    matched = match_schemes(session.slots)
    session.matched_scheme_ids = [s["id"] for s in matched]

    lower = transcript.lower()
    prompt_key = session.stage

    if session.stage == "intake":
        if matched:
            session.stage = "doc_audit"
            session.audit_status = _build_audit_status(matched, "", session.audit_status)
            prompt_key = "doc_audit"
        else:
            prompt_key = "intake_followup"

    elif session.stage == "doc_audit":
        session.audit_status = _build_audit_status(matched, transcript, session.audit_status)
        if session.audit_status["confirmed"]:
            session.stage = "form_mirror"
            session.form_mirror = _build_form_mirror(session, matched)
            prompt_key = "form_mirror"
        else:
            prompt_key = "doc_audit"

    elif session.stage == "form_mirror":
        session.form_mirror = _build_form_mirror(session, matched)
        if _contains_any(
            lower,
            (
                "confirm",
                "ok",
                "yes",
                "generate",
                "packet",
                "pdf",
                "సరే",
                "నిర్ధారించు",
                "అవును",
                "ठीक",
                "कन्फर्म",
                "हाँ",
            ),
        ):
            session.stage = "ready_for_packet"
            prompt_key = "ready_for_packet"
        else:
            prompt_key = "form_mirror"

    elif session.stage == "ready_for_packet":
        session.form_mirror = _build_form_mirror(session, matched)
        prompt_key = "ready_for_packet"

    prompts = _format_prompt(prompt_key, session.language)
    session.history.append({"role": "assistant", "text": prompts["prompt_local"]})

    return {
        "session_id": session.session_id,
        "language": session.language,
        "stage": session.stage,
        "prompt_local": prompts["prompt_local"],
        "prompt_en": prompts["prompt_en"],
        "slots": session.slots,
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
                "required_documents": s["required_documents"],
            }
            for s in matched
        ],
        "audit_status": session.audit_status,
        "form_mirror": session.form_mirror,
    }
