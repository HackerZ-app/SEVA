import { useCallback, useEffect, useRef, useState } from "react";

const LANG_LOCALE = {
  te: "te-IN",
  hi: "hi-IN",
};

function findMatchingVoice(targetLang) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices?.() || [];
  const normalizedLang = (targetLang || "te").toLowerCase();
  const normalizedLocale = (LANG_LOCALE[normalizedLang] || "te-IN").toLowerCase();

  return (
    voices.find((v) => {
      const vLang = (v.lang || "").toLowerCase().replace("_", "-");
      return vLang === normalizedLocale;
    }) ||
    voices.find((v) => {
      const vLang = (v.lang || "").toLowerCase().replace("_", "-");
      return vLang === normalizedLang || vLang.startsWith(`${normalizedLang}-`);
    }) ||
    null
  );
}

/**
 * Voice & Audio hook supporting:
 * - Wispr Flow WebSocket streaming (/api/stt/ws) when active
 * - Browser Web Speech API (SpeechRecognition) in keyless mode
 * - Graceful fallback to sample scenarios / text input if mic or STT is unavailable
 * - Localized TTS readback via window.speechSynthesis with /api/tts MP3 fallback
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
  const audioRef = useRef(null);
  const speechTokenRef = useRef(0);

  const wisprActive = capabilities?.wispr_flow === "active";

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const warmUpVoices = () => {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // ignore
      }
    };
    warmUpVoices();
    if (typeof window.speechSynthesis.addEventListener === "function") {
      window.speechSynthesis.addEventListener("voiceschanged", warmUpVoices);
      return () => {
        window.speechSynthesis.removeEventListener("voiceschanged", warmUpVoices);
      };
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    speechTokenRef.current += 1;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (audioRef.current) {
      const audio = audioRef.current;
      audioRef.current = null;
      try {
        audio.onplay = null;
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // ignore
      }
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (text, langOverride) => {
      if (!text || isMuted) return;
      if (typeof window === "undefined") return;

      stopSpeaking();
      const token = speechTokenRef.current;
      const lang = langOverride || language || "te";
      const matchingVoice = findMatchingVoice(lang);

      if (matchingVoice && "speechSynthesis" in window) {
        try {
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.voice = matchingVoice;
          utterance.lang = matchingVoice.lang || LANG_LOCALE[lang] || "te-IN";
          utterance.rate = 0.96;
          utterance.onstart = () => {
            if (speechTokenRef.current === token) setIsSpeaking(true);
          };
          utterance.onend = () => {
            if (speechTokenRef.current === token) setIsSpeaking(false);
          };
          utterance.onerror = () => {
            if (speechTokenRef.current === token) setIsSpeaking(false);
          };
          window.speechSynthesis.speak(utterance);
          return;
        } catch {
          if (speechTokenRef.current === token) setIsSpeaking(false);
        }
      }

      if (typeof Audio === "undefined") return;
      try {
        const audio = new Audio(
          `/api/tts?lang=${encodeURIComponent(lang)}&text=${encodeURIComponent(text)}`
        );
        audioRef.current = audio;
        audio.onplay = () => {
          if (speechTokenRef.current === token) setIsSpeaking(true);
        };
        audio.onended = () => {
          if (audioRef.current === audio) audioRef.current = null;
          if (speechTokenRef.current === token) setIsSpeaking(false);
        };
        audio.onerror = () => {
          if (audioRef.current === audio) audioRef.current = null;
          if (speechTokenRef.current === token) setIsSpeaking(false);
        };
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {
            if (audioRef.current === audio) audioRef.current = null;
            if (speechTokenRef.current === token) setIsSpeaking(false);
          });
        }
      } catch {
        audioRef.current = null;
        if (speechTokenRef.current === token) setIsSpeaking(false);
      }
    },
    [isMuted, language, stopSpeaking]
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
