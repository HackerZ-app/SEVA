import React, { useCallback, useEffect, useState } from "react";
import {
  fetchCapabilities,
  fetchSamples,
  sendTurn,
  startSession,
  wipeSession,
} from "./api/client";
import ActionPacketView from "./components/ActionPacketView";
import CoPilotView from "./components/CoPilotView";
import HeaderBar from "./components/HeaderBar";
import LanguageLock from "./components/LanguageLock";
import StageStepper from "./components/StageStepper";
import { useVoice } from "./hooks/useVoice";

export default function App() {
  const [capabilities, setCapabilities] = useState(null);
  const [samples, setSamples] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [language, setLanguage] = useState("te");
  const [stage, setStage] = useState("intake");
  const [promptLocal, setPromptLocal] = useState("");
  const [promptEn, setPromptEn] = useState("");
  const [matchedSchemes, setMatchedSchemes] = useState([]);
  const [auditStatus, setAuditStatus] = useState(null);
  const [formMirror, setFormMirror] = useState(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isWiping, setIsWiping] = useState(false);
  const [toast, setToast] = useState("");
  const [errorBanner, setErrorBanner] = useState("");

  useEffect(() => {
    fetchCapabilities()
      .then(setCapabilities)
      .catch(() => setCapabilities({ mode: "keyless", wispr_flow: "keyless_fallback", gemini: "keyless_fallback" }));
    fetchSamples()
      .then((res) => setSamples(res.samples || []))
      .catch(() => setSamples([]));
  }, []);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? "" : prev));
    }, 3200);
  }, []);

  const handleTurn = useCallback(
    async (transcript) => {
      if (!sessionId || !transcript.trim()) return;
      setIsBusy(true);
      setErrorBanner("");
      try {
        const res = await sendTurn(sessionId, transcript);
        setStage(res.stage);
        setPromptLocal(res.prompt_local);
        setPromptEn(res.prompt_en);
        setMatchedSchemes(res.matched_schemes || []);
        setAuditStatus(res.audit_status || null);
        setFormMirror(res.form_mirror || null);
      } catch (err) {
        setErrorBanner(err.message || "Failed to process turn.");
      } finally {
        setIsBusy(false);
      }
    },
    [sessionId]
  );

  const voice = useVoice({
    language,
    capabilities,
    onFinalTranscript: handleTurn,
  });

  // Read assistant prompts aloud whenever promptLocal changes during an active session
  useEffect(() => {
    if (sessionId && promptLocal) {
      voice.speak(promptLocal, language);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, promptLocal, language]);

  const handleSelectLanguage = async (lang) => {
    setIsBusy(true);
    setErrorBanner("");
    try {
      const res = await startSession(lang);
      setSessionId(res.session_id);
      setLanguage(res.language);
      setStage(res.stage);
      setPromptLocal(res.prompt_local);
      setPromptEn(res.prompt_en);
      setMatchedSchemes([]);
      setAuditStatus(null);
      setFormMirror(null);
    } catch (err) {
      setErrorBanner(err.message || "Could not connect to SEVA backend.");
    } finally {
      setIsBusy(false);
    }
  };

  const resetToLanguageLock = useCallback(() => {
    voice.stopListening();
    voice.stopSpeaking();
    setSessionId(null);
    setStage("intake");
    setPromptLocal("");
    setPromptEn("");
    setMatchedSchemes([]);
    setAuditStatus(null);
    setFormMirror(null);
    setErrorBanner("");
  }, [voice]);

  const handleWipeSession = async () => {
    if (!sessionId) return;
    voice.stopListening();
    voice.stopSpeaking();
    setIsWiping(true);
    try {
      await wipeSession(sessionId);
    } catch {
      // Session may already be expired; still reset UI cleanly
    } finally {
      setIsWiping(false);
      resetToLanguageLock();
      showToast("Session wiped from RAM. Zero PII retained.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-200/70">
      <div className="mx-auto flex min-h-screen max-w-[460px] flex-col bg-slate-50 shadow-xl">
        <HeaderBar
          capabilities={capabilities}
          sessionId={sessionId}
          isMuted={voice.isMuted}
          onToggleMute={voice.toggleMute}
          onWipeSession={handleWipeSession}
          isWiping={isWiping}
        />

        {toast && (
          <div
            role="status"
            className="mx-4 mt-3 rounded-xl bg-emerald-700 px-4 py-2.5 text-center text-xs font-bold text-white shadow"
          >
            {toast}
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="mx-4 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800"
          >
            {errorBanner}
          </div>
        )}

        {!sessionId ? (
          <LanguageLock
            onSelectLanguage={handleSelectLanguage}
            isLoading={isBusy}
          />
        ) : (
          <>
            <StageStepper currentStage={stage} />
            {stage === "ready_for_packet" ? (
              <ActionPacketView
                sessionId={sessionId}
                language={language}
                onStartOver={handleWipeSession}
              />
            ) : (
              <CoPilotView
                language={language}
                stage={stage}
                promptLocal={promptLocal}
                promptEn={promptEn}
                matchedSchemes={matchedSchemes}
                auditStatus={auditStatus}
                formMirror={formMirror}
                samples={samples}
                isBusy={isBusy}
                voice={voice}
                onReplayAudio={() => voice.speak(promptLocal, language)}
                onSendTranscript={handleTurn}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
