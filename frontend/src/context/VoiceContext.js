import React, { createContext, useContext, useState, useRef } from "react";

const VoiceContext = createContext(null);

export function VoiceProvider({ children }) {
  const [appContext, setAppContext] = useState(null);
  const [draft, setDraft] = useState(null);
  const [voiceSettings, setVoiceSettingsState] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("creditai_voice_settings")) || { voice: "Charon" };
    } catch { return { voice: "Charon" }; }
  });

  function saveVoiceSettings(s) {
    setVoiceSettingsState(s);
    try { localStorage.setItem("creditai_voice_settings", JSON.stringify(s)); } catch {}
  }

  const speakFeedbackRef = useRef(null);

  function speakFeedback(text) {
    if (speakFeedbackRef.current) {
      speakFeedbackRef.current(text);
    } else {
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.rate = 0.95;
        window.speechSynthesis.speak(utt);
      } catch {}
    }
  }

  return (
    <VoiceContext.Provider value={{
      appContext, setAppContext,
      draft, setDraft,
      voiceSettings, saveVoiceSettings,
      speakFeedback, speakFeedbackRef,
    }}>
      {children}
    </VoiceContext.Provider>
  );
}

export const useVoiceContext = () => useContext(VoiceContext);