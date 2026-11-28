import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Keyboard,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
} from "lucide-react";

const FIELD_LABELS = {
  applicant_age: "Applicant Age",
  state: "State",
  gender: "Gender",
  marital_status: "Marital Status",
  occupation: "Occupation",
  school_going_children: "School Children",
  ration_card_category: "Ration Card",
  bank_dbt_status: "Bank DBT Status",
  self_service_fee: "Official Self-Service Fee",
};

function formatMirrorValue(key, val) {
  if (typeof val !== "string") return String(val);
  if (key === "self_service_fee" || key === "ration_card_category") return val;
  return val.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

export default function CoPilotView({
  language,
  stage,
  promptLocal,
  promptEn,
  matchedSchemes,
  auditStatus,
  formMirror,
  samples,
  isBusy,
  voice,
  onReplayAudio,
  onSendTranscript,
}) {
  const [samplesOpen, setSamplesOpen] = useState(true);
  const [textOpen, setTextOpen] = useState(false);
  const [textInput, setTextInput] = useState("");

  const handleTextSubmit = (e) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || isBusy) return;
    setTextInput("");
    onSendTranscript(trimmed);
  };

  const confirmAuditLabel =
    language === "te"
      ? "అన్నీ సిద్ధంగా ఉన్నాయి (సరే)"
      : "सभी कागजात तैयार हैं (ठीक है)";

  const confirmMirrorLabel =
    language === "te"
      ? "వివరాలు సరైనవి — ప్యాకెట్ తయారు చేయి"
      : "विवरण सही हैं — एक्शन पैकेट बनाएं";

  return (
    <div className="flex flex-1 flex-col justify-between">
      {/* Top/Middle Scrollable Guidance Area */}
      <div className="space-y-4 px-4 py-4">
        {/* Assistant Spoken Prompt Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
              <Sparkles className="h-3.5 w-3.5" />
              SEVA Guide ({language === "te" ? "తెలుగు" : "हिन्दी"})
            </span>
            <button
              type="button"
              onClick={onReplayAudio}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-200 active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Replay Audio</span>
            </button>
          </div>
          <p className="text-base font-semibold leading-relaxed text-slate-900">
            {promptLocal}
          </p>
          {promptEn && (
            <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
              {promptEn}
            </p>
          )}
        </div>

        {/* Matched Schemes Badges */}
        {matchedSchemes?.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Matched Eligible Schemes ({matchedSchemes.length})
            </h2>
            <div className="grid grid-cols-1 gap-2">
              {matchedSchemes.map((s) => (
                <div
                  key={s.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {language === "te" ? s.name_te : s.name_hi}
                    </div>
                    <div className="text-xs text-slate-600">{s.name_en}</div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white">
                    {s.level} • ₹0
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Stage: Document Audit Warning Cards */}
        {stage === "doc_audit" && (
          <div className="space-y-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-amber-900">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
              <h2 className="text-sm font-bold">
                Rejection-Proof Document Audit
              </h2>
            </div>

            <div className="space-y-2">
              {(auditStatus?.warnings || []).map((w, i) => (
                <div
                  key={`${w.scheme_id}-${w.code}-${i}`}
                  className="rounded-xl border border-amber-200 bg-white p-3"
                >
                  <p className="text-sm font-semibold text-slate-900">
                    {language === "te" ? w.title_te : w.title_hi}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">{w.title_en}</p>
                  <p className="mt-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
                    Fix: {w.fix_en}
                  </p>
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onSendTranscript(language === "te" ? "అన్నీ ఉన్నాయి, సరే" : "सब तैयार है, ठीक है")
              }
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{confirmAuditLabel}</span>
            </button>
          </div>
        )}

        {/* Stage: Live Form Mirror */}
        {stage === "form_mirror" && formMirror && (
          <div className="space-y-3 rounded-2xl border-2 border-slate-800 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-900">
                <ClipboardCheck className="h-5 w-5 text-emerald-600" />
                <h2 className="text-sm font-bold">Live Form Mirror</h2>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                Fee: {formMirror.self_service_fee || "₹0"}
              </span>
            </div>

            <dl className="divide-y divide-slate-100 text-xs">
              {Object.entries(FIELD_LABELS).map(([key, label]) => {
                const val = formMirror[key];
                if (val === undefined || val === null || val === "") return null;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between py-2"
                  >
                    <dt className="font-medium text-slate-500">{label}</dt>
                    <dd className="font-bold text-slate-900">
                      {formatMirrorValue(key, val)}
                    </dd>
                  </div>
                );
              })}
            </dl>

            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onSendTranscript(language === "te" ? "నిర్ధారించు" : "कन्फर्म")
              }
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>{confirmMirrorLabel}</span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom Voice Control Dock */}
      <div className="sticky bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 pb-4 pt-3 backdrop-blur">
        {voice.voiceNotice && (
          <div className="mb-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {voice.voiceNotice}
          </div>
        )}

        {voice.interimTranscript && (
          <div className="mb-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
            Listening: “{voice.interimTranscript}”
          </div>
        )}

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={voice.startListening}
            className={`flex min-h-[54px] flex-1 items-center justify-center gap-2.5 rounded-2xl px-4 text-sm font-bold text-white shadow-md transition active:scale-[0.98] disabled:opacity-60 ${
              voice.isListening
                ? "mic-pulse bg-emerald-600"
                : "bg-slate-900 hover:bg-slate-800"
            }`}
          >
            {voice.isListening ? (
              <>
                <MicOff className="h-5 w-5" />
                <span>Listening... Tap to Stop</span>
              </>
            ) : (
              <>
                <Mic className="h-5 w-5 text-emerald-400" />
                <span>
                  {language === "te"
                    ? "మాట్లాడటానికి నొక్కండి (Tap to Speak)"
                    : "बोलने के लिए दबाएं (Tap to Speak)"}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTextOpen((v) => !v)}
            aria-label="Toggle text input"
            title="Type response"
            className={`flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-2xl border transition active:scale-95 ${
              textOpen
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <Keyboard className="h-5 w-5" />
          </button>
        </div>

        {/* Optional Text Fallback Input */}
        {textOpen && (
          <form onSubmit={handleTextSubmit} className="mt-2.5 flex gap-2">
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                language === "te"
                  ? "ఇక్కడ టైప్ చేయండి..."
                  : "यहाँ लिखें..."
              }
              className="min-h-[44px] flex-1 rounded-xl border border-slate-300 px-3 text-sm focus:border-emerald-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isBusy || !textInput.trim()}
              className="flex min-h-[44px] items-center gap-1 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>Send</span>
            </button>
          </form>
        )}

        {/* Collapsible One-Click Sample Scenarios Drawer */}
        {samples?.length > 0 && (
          <div className="mt-3 border-t border-slate-100 pt-2">
            <button
              type="button"
              onClick={() => setSamplesOpen((v) => !v)}
              className="flex w-full items-center justify-between py-1 text-xs font-bold text-slate-600"
            >
              <span>Try Sample Voice Scenarios ({samples.length})</span>
              {samplesOpen ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronUp className="h-4 w-4" />
              )}
            </button>

            {samplesOpen && (
              <div className="mt-1.5 space-y-1.5">
                {[...samples]
                  .sort((a, b) =>
                    a.language === language && b.language !== language
                      ? -1
                      : b.language === language && a.language !== language
                      ? 1
                      : 0
                  )
                  .map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => onSendTranscript(sample.transcript)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-emerald-400 hover:bg-emerald-50/50 active:scale-[0.99] disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        {sample.title}
                      </span>
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                        {sample.language}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-600">
                      {sample.transcript_en}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
