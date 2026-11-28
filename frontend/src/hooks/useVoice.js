import { useCallback, useEffect, useRef, useState } from "react";

const LANG_LOCALE = {
  te: "te-IN",
  hi: "hi-IN",
};

/**
 * Voice & Audio hook supporting:
 * - Wispr Flow WebSocket streaming (/api/stt/ws) when active
 * - Browser Web Speech API (SpeechRecognition) in keyless mode
 * - Graceful fallback to sample scenarios / text input if mic or STT is unavailable
 * - Localized TTS readback via window.speechSynthesis with Mute / Replay controls
 */
export function useVoice({ language, capabilities, onFinalTranscript }) {
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [voiceNotice, setVoiceNotice] = useState("");
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const recognitionRef = useRef(null);
  const wsRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);

  const wisprActive = capabilities?.wispr_flow === "active";

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (text, langOverride) => {
      if (!text || isMuted) return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        const targetLang = langOverride || language || "te";
        utterance.lang = LANG_LOCALE[targetLang] || "te-IN";
        utterance.rate = 0.96;
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
      }
    },
    [isMuted, language]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) stopSpeaking();
      return next;
    });
  }, [stopSpeaking]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== "inactive") {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      mediaRecorderRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setIsListening(false);
  }, []);

  const startWebSpeech = useCallback(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceNotice(
        "Voice recognition is not supported in this browser. Use Sample Scenarios or Text Input below."
      );
      return;
    }

    setVoiceNotice("");
    setInterimTranscript("");

    const recognition = new SpeechRecognition();
    recognition.lang = LANG_LOCALE[language] || "te-IN";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalText = "";

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += chunk;
        } else {
          interim += chunk;
        }
      }
      setInterimTranscript(finalText || interim);
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setVoiceNotice(
          "Microphone permission denied. Please use Sample Scenarios or Text Input below."
        );
      } else if (event.error === "no-speech") {
        setVoiceNotice("No speech detected. Tap the mic to try again or use a sample.");
      } else {
        setVoiceNotice(
          "Voice input unavailable right now. Use Sample Scenarios or Text Input below."
        );
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
      const trimmed = finalText.trim();
      setInterimTranscript("");
      if (trimmed && onFinalTranscript) {
        onFinalTranscript(trimmed);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceNotice(
        "Could not start microphone. Use Sample Scenarios or Text Input below."
      );
    }
  }, [language, onFinalTranscript]);

  const startWisprStream = useCallback(async () => {
    setVoiceNotice("");
    setInterimTranscript("");

    if (!navigator.mediaDevices?.getUserMedia) {
      startWebSpeech();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const wsProtocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${wsProtocol}//${window.location.host}/api/stt/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsListening(true);
        if (typeof MediaRecorder !== "undefined") {
          const recorder = new MediaRecorder(stream);
          mediaRecorderRef.current = recorder;
          recorder.ondataavailable = async (ev) => {
            if (ev.data.size > 0 && ws.readyState === WebSocket.OPEN) {
              const buffer = await ev.data.arrayBuffer();
              const bytes = new Uint8Array(buffer);
              let binary = "";
              for (let i = 0; i < bytes.length; i += 1) {
                binary += String.fromCharCode(bytes[i]);
              }
              ws.send(
                JSON.stringify({
                  language,
                  audio_base64: btoa(binary),
                })
              );
            }
          };
          recorder.start(400);
        }
      };

      ws.onmessage = (msg) => {
        try {
          const data = JSON.parse(msg.data);
          if (data.status === "keyless_fallback") {
            stopListening();
            startWebSpeech();
            return;
          }
          if (data.transcript) {
            setInterimTranscript(data.transcript);
            if (onFinalTranscript) {
              onFinalTranscript(data.transcript);
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        stopListening();
        startWebSpeech();
      };

      ws.onclose = () => {
        setIsListening(false);
      };
    } catch {
      setVoiceNotice(
        "Microphone permission denied. Please use Sample Scenarios or Text Input below."
      );
      stopListening();
    }
  }, [language, onFinalTranscript, startWebSpeech, stopListening]);

  const startListening = useCallback(() => {
    stopSpeaking();
    if (isListening) {
      stopListening();
      return;
    }
    if (wisprActive) {
      startWisprStream();
    } else {
      startWebSpeech();
    }
  }, [isListening, startWebSpeech, startWisprStream, stopListening, stopSpeaking, wisprActive]);

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  return {
    isListening,
    interimTranscript,
    voiceNotice,
    isMuted,
    isSpeaking,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    toggleMute,
  };
}
