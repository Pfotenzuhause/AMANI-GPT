import React, { useState, useEffect, useRef } from "react";
import { 
  Sparkles, 
  Plus, 
  Trash2, 
  Settings, 
  Send, 
  Mic, 
  MicOff, 
  Image as ImageIcon, 
  Volume2, 
  VolumeX, 
  Copy, 
  Check, 
  Menu, 
  X, 
  ChevronDown, 
  Key, 
  FileText, 
  Brain, 
  ExternalLink,
  MessageSquare,
  Languages,
  User,
  Sliders,
  HelpCircle
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { PRESET_PERSONALITIES } from "./personalities";
import { PRESET_THEMES } from "./themes";
import { ChatSession, Message, AppPreferences, FileAttachment, ChatPart, Personality, AmaniTheme } from "./types";
import { MarkdownView } from "./components/MarkdownView";

// Fallbacks for browser speech recognition
const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export default function App() {
  // --- Persistent States ---
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    const saved = localStorage.getItem("amani_gpt_sessions");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Error loading chat sessions", e);
      }
    }
    return [];
  });

  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const saved = localStorage.getItem("amani_gpt_active_session");
    return saved || null;
  });

  const [preferences, setPreferences] = useState<AppPreferences>(() => {
    const saved = localStorage.getItem("amani_gpt_preferences");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error("Error loading preferences", e);
      }
    }
    return {
      userName: "Jan",
      greetingPrefix: "Hallo",
      themeId: "midnight",
      personalityId: "standard",
      speechEngine: "browser",
      selectedVoice: "Kore", // Standard for Gemini-TTS
      temperature: 0.7,
      customKey1: "",
      customKey2: ""
    };
  });

  // --- UI Layout / Temp States ---
  const [inputText, setInputText] = useState("");
  const [attachedFiles, setAttachedFiles] = useState<FileAttachment[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => typeof window !== "undefined" ? window.innerWidth >= 1024 : false);
  const [errorStatus, setErrorStatus] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingSessionTitle, setEditingSessionTitle] = useState("");
  const [showPersonalityDropdown, setShowPersonalityDropdown] = useState(false);

  // For Text-to-Speech playing state
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<any>(null);

  const [thinkingStep, setThinkingStep] = useState(0);

  // Cycle status texts during thinking state
  useEffect(() => {
    if (!isGenerating) {
      setThinkingStep(0);
      return;
    }
    const interval = setInterval(() => {
      setThinkingStep(prev => (prev + 1) % 4);
    }, 1800);
    return () => clearInterval(interval);
  }, [isGenerating]);

  // Extract selected structures
  const activeTheme = PRESET_THEMES.find(t => t.id === preferences.themeId) || PRESET_THEMES[0];
  const activePersonality = PRESET_PERSONALITIES.find(p => p.id === preferences.personalityId) || PRESET_PERSONALITIES[0];
  const activeSession = sessions.find(s => s.id === activeSessionId) || null;

  // --- Sync storage ---
  useEffect(() => {
    localStorage.setItem("amani_gpt_sessions", JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    localStorage.setItem("amani_gpt_preferences", JSON.stringify(preferences));
  }, [preferences]);

  useEffect(() => {
    if (activeSessionId) {
      localStorage.setItem("amani_gpt_active_session", activeSessionId);
    } else {
      localStorage.removeItem("amani_gpt_active_session");
    }
  }, [activeSessionId]);

  // --- Responsive window resizing watcher ---
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        setSidebarOpen(false);
      } else {
        setSidebarOpen(true);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // --- Scroll to bottom on new messages ---
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeSession?.messages, isGenerating]);

  // --- Audio Cleanup ---
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // --- Setup browser SpeechRecognition if supported ---
  useEffect(() => {
    if (SpeechRecognitionAPI) {
      const rec = new SpeechRecognitionAPI();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "de-DE";

      rec.onresult = (event: any) => {
        let interimTranscript = "";
        let finalTranscript = "";

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }
        
        if (finalTranscript) {
          setInputText(prev => prev + (prev.endsWith(" ") || prev === "" ? "" : " ") + finalTranscript);
        }
      };

      rec.onerror = (e: any) => {
        console.error("Speech Recognition Error", e);
        setIsRecording(false);
      };

      rec.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = rec;
    }
  }, []);

  // --- Toggle Dictation ---
  const handleToggleRecording = () => {
    if (!recognitionRef.current) {
      alert("Spracherkennung wird von deinem Browser nicht unterstützt. Bitte benutze Google Chrome oder Safari.");
      return;
    }

    if (isRecording) {
      recognitionRef.current.stop();
      setIsRecording(false);
    } else {
      setErrorStatus(null);
      setIsRecording(true);
      try {
        recognitionRef.current.start();
      } catch (e) {
        console.error(e);
        setIsRecording(false);
      }
    }
  };

  // --- Start a brand new session ---
  const handleCreateNewSession = (personalityId = preferences.personalityId) => {
    const newSessionId = `session_${Date.now()}`;
    const newSession: ChatSession = {
      id: newSessionId,
      title: `Neuer Chat (${PRESET_PERSONALITIES.find(p => p.id === personalityId)?.name || "Standard"})`,
      messages: [],
      createdAt: Date.now(),
      personalityId: personalityId,
      temperature: preferences.temperature,
      customKey1: preferences.customKey1,
      customKey2: preferences.customKey2
    };

    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newSessionId);
    setErrorStatus(null);
    setInputText("");
    setAttachedFiles([]);
  };

  // --- Rename session title ---
  const handleSaveSessionTitle = (sessionId: string) => {
    if (!editingSessionTitle.trim()) return;
    setSessions(prev => prev.map(s => {
      if (s.id === sessionId) {
        return { ...s, title: editingSessionTitle.trim() };
      }
      return s;
    }));
    setEditingSessionId(null);
  };

  // --- Delete session ---
  const handleDeleteSession = (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessions(prev => prev.filter(s => s.id !== sessionId));
    if (activeSessionId === sessionId) {
      const remain = sessions.filter(s => s.id !== sessionId);
      if (remain.length > 0) {
        setActiveSessionId(remain[0].id);
      } else {
        setActiveSessionId(null);
      }
    }
  };

  // --- Load file attachments to state ---
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file: File) => {
      if (!file.type.startsWith("image/")) {
        alert("Nur Bilddateien werden für Multimodal-Chat unterstützt.");
        return;
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        const base64Data = reader.result as string;
        // Strip data:image/jpeg;base64, prefix for backend Gemini API
        const cleanedBase64 = base64Data.split(",")[1];

        const attachment: FileAttachment = {
          name: file.name,
          mimeType: file.type,
          data: cleanedBase64,
          size: file.size
        };

        setAttachedFiles(prev => [...prev, attachment]);
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // --- Handle message submission ---
  const handleSendMessage = async (textToSend?: string) => {
    const queryText = (textToSend || inputText).trim();
    if (!queryText && attachedFiles.length === 0) return;
    if (isGenerating) return;

    // 1. If currently there is no active session, bootstrap one immediately
    let currentSession = activeSession;
    let actualSessionId = activeSessionId;

    if (!currentSession) {
      const newSessionId = `session_${Date.now()}`;
      actualSessionId = newSessionId;
      const initialSession: ChatSession = {
        id: newSessionId,
        title: queryText.substring(0, 26) || "Bild-Anfrage",
        messages: [],
        createdAt: Date.now(),
        personalityId: preferences.personalityId,
        temperature: preferences.temperature,
        customKey1: preferences.customKey1,
        customKey2: preferences.customKey2
      };
      
      currentSession = initialSession;
      setSessions(prev => [initialSession, ...prev]);
      setActiveSessionId(newSessionId);
    }

    // 2. Format user prompt part
    const promptParts: ChatPart[] = [];
    if (queryText) {
      promptParts.push({ text: queryText });
    }
    
    // Attach images
    attachedFiles.forEach(file => {
      promptParts.push({
        inlineData: {
          mimeType: file.mimeType,
          data: file.data
        }
      });
    });

    const userMessage: Message = {
      id: `msg_user_${Date.now()}`,
      role: "user",
      parts: promptParts,
      createdAt: Date.now()
    };

    // 3. Update the temporary states & chat history list
    const updatedMessages = [...(currentSession.messages || []), userMessage];
    
    // Auto-update title if it was named default
    const isNewChat = currentSession.messages.length === 0;
    const computedTitle = isNewChat && queryText 
      ? (queryText.length > 25 ? queryText.substring(0, 25) + "..." : queryText)
      : currentSession.title;

    setSessions(prev => prev.map(s => {
      if (s.id === actualSessionId) {
        return { 
          ...s, 
          title: computedTitle,
          messages: updatedMessages 
        };
      }
      return s;
    }));

    setInputText("");
    setAttachedFiles([]);
    setIsGenerating(true);
    setErrorStatus(null);

    // Stop recording if active
    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
    }

    try {
      // 4. Send API query with failover configs
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messages: updatedMessages,
          systemInstruction: PRESET_PERSONALITIES.find(p => p.id === currentSession?.personalityId)?.systemInstruction,
          temperature: currentSession?.temperature || preferences.temperature,
          customKey1: preferences.customKey1,
          customKey2: preferences.customKey2,
          personalityName: PRESET_PERSONALITIES.find(p => p.id === currentSession?.personalityId)?.displayName
        })
      });

      const responseData = await response.json();

      if (!response.ok) {
        throw new Error(responseData.error || `Server returned error status ${response.status}`);
      }

      // 5. Append generated response with key rotation details
      const modelMessage: Message = {
        id: `msg_model_${Date.now()}`,
        role: "model",
        parts: [{ text: responseData.text }],
        createdAt: Date.now(),
        keyUsed: responseData.keyUsed,
        grounding: responseData.grounding
      };

      setSessions(prev => prev.map(s => {
        if (s.id === actualSessionId) {
          return {
            ...s,
            messages: [...updatedMessages, modelMessage]
          };
        }
        return s;
      }));



    } catch (err: any) {
      console.error(err);
      setErrorStatus(err.message || "Es ist ein unerwarteter Verbindungsfehler aufgetreten.");
      
      // Remove last user message from history for safe retry
      setSessions(prev => prev.map(s => {
        if (s.id === actualSessionId) {
          return {
            ...s,
            messages: currentSession ? currentSession.messages : []
          };
        }
        return s;
      }));
    } finally {
      setIsGenerating(false);
    }
  };

  // --- Voice speaking controls ---
  const handleSpeakText = async (text: string, msgId: string) => {
    // If already playing the same message, toggle stop
    if (playingMessageId === msgId) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      setPlayingMessageId(null);
      return;
    }

    // Stop current speaking
    if (audioRef.current) audioRef.current.pause();
    if (typeof window !== "undefined" && window.speechSynthesis) {
       window.speechSynthesis.cancel();
    }

    setPlayingMessageId(msgId);

    // Filter formatting characters out of raw text for fluid synthesis
    const speechCleanedText = text
      .replace(/```[\s\S]*?```/g, "[Codeblock ausgelassen]")
      .replace(/[*#`_>\[\]]/g, "")
      .trim();

    if (preferences.speechEngine === "browser") {
      // Browser SpeechSynthesis
      if (typeof window !== "undefined" && window.speechSynthesis) {
        const utterance = new SpeechSynthesisUtterance(speechCleanedText);
        utterance.lang = "de-DE";
        
        // Find best German voice
        const voices = window.speechSynthesis.getVoices();
        const preferredWebVoice = voices.find(v => v.lang.startsWith("de") && v.name.toLowerCase().includes("google"));
        if (preferredWebVoice) {
          utterance.voice = preferredWebVoice;
        }

        utterance.onend = () => {
          setPlayingMessageId(null);
        };
        utterance.onerror = () => {
          setPlayingMessageId(null);
        };
        
        window.speechSynthesis.speak(utterance);
      } else {
        alert("Lokale Sprachausgabe wird von Ihrem Browser nicht unterstützt.");
        setPlayingMessageId(null);
      }
    } else if (preferences.speechEngine === "gemini") {
      // Gemini High-Fidelity Neural TTS via Server API
      try {
        const res = await fetch("/api/speech", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: speechCleanedText.substring(0, 1000), // Safety clip limits
            voice: preferences.selectedVoice,
            customKey1: preferences.customKey1,
            customKey2: preferences.customKey2
          })
        });

        if (!res.ok) {
          const errData = await res.json();
          throw new Error(errData.error || "Fehler beim Erzeugen der Stimme");
        }

        const data = await res.json();
        if (data.audio) {
          const audioUrl = `data:audio/wav;base64,${data.audio}`;
          const audio = new Audio(audioUrl);
          audioRef.current = audio;
          audio.play();
          audio.onended = () => {
            setPlayingMessageId(null);
          };
        } else {
          setPlayingMessageId(null);
          alert("Fehler bei der Audio-Generierung");
        }
      } catch (err: any) {
        console.error(err);
        setPlayingMessageId(null);
        alert(`Konnte die Gemini AI-Audiospur nicht abspielen: ${err.message}`);
      }
    } else {
      setPlayingMessageId(null);
    }
  };

  // --- Reset/Clear triggers ---
  const handleClearAllHistory = () => {
    if (confirm("Möchtest du wirklich alle Chat-Verläufe unwiderruflich löschen?")) {
      setSessions([]);
      setActiveSessionId(null);
      setErrorStatus(null);
      setInputText("");
      setAttachedFiles([]);
    }
  };

  const handleRemoveFileAttachment = (idx: number) => {
    setAttachedFiles(prev => prev.filter((_, i) => i !== idx));
  };

  // --- Quick Prompt suggestions click handler ---
  const handleSuggestionClick = (suggestion: string) => {
    handleSendMessage(suggestion);
  };

  // --- Quick Theme variables helper properties ---
  const isLight = activeTheme.id === "editorial";
  const borderClass = isLight ? "border-stone-200/80" : "border-white/5";
  const textMutedClass = isLight ? "text-stone-500" : "text-[#8e9196]";
  const userBg = activeTheme.accentColor ? activeTheme.accentColor.split(" ")[0] : "bg-indigo-600";

  // Dynamic Settings Modal Styling Config
  const modalBg = isLight 
    ? "bg-stone-50 text-stone-900" 
    : activeTheme.id === "midnight" 
      ? "bg-slate-950 text-slate-100"
      : activeTheme.id === "forest"
        ? "bg-zinc-950 text-zinc-100"
        : "bg-neutral-950 text-stone-200";

  const modalBorder = isLight ? "border-stone-200/90" : "border-white/10";
  const modalHeaderBorder = isLight ? "border-stone-200/80" : "border-white/5";
  const modalAccentText = isLight ? "text-amber-600" : "text-indigo-400";
  const modalInputBg = isLight ? "bg-white text-stone-900 border-stone-200" : "bg-stone-900 text-white border-white/5";
  const modalInputBgKeys = isLight ? "bg-stone-100/50 text-stone-900 border-stone-200/80" : "bg-stone-950 text-white border-white/5";
  const modalSubtleText = isLight ? "text-stone-500" : "text-stone-400";

  return (
    <div id="amani-app-root" className={`flex h-screen w-screen overflow-hidden font-sans ${activeTheme.bgClass} transition-colors duration-300`}>
      
      {/* Sidebar Backdrop Overlay on Mobile & iPad / Tablet */}
      {sidebarOpen && (
        <div 
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-20 bg-black/60 backdrop-blur-xs lg:hidden cursor-pointer"
          title="Schließen"
        />
      )}

      {/* 1. Sidebar Panel */}
      <aside 
        id="side-panel"
        className={`fixed inset-y-0 left-0 z-30 flex flex-col border-r h-full transition-transform duration-300 transform 
          ${sidebarOpen ? "translate-x-0 w-80" : "-translate-x-full w-0"} 
          lg:relative lg:translate-x-0 ${sidebarOpen ? "lg:w-80" : "lg:w-0"}
          ${activeTheme.sidebarClass} overflow-hidden`}
      >
        {/* Sidebar Header */}
        <div id="side-brand" className="p-5 flex items-center justify-between border-b border-white/5">
          <div className="flex items-center space-x-3 select-none">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-400 via-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-indigo-500/10 animate-pulse">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-stone-200 to-stone-400 bg-clip-text text-transparent">Amani GPT</h1>
              <span className="text-[10px] text-indigo-400 uppercase tracking-widest font-mono">Mitternachts-KI</span>
            </div>
          </div>
          <button 
            type="button"
            onClick={() => setSidebarOpen(false)} 
            className="lg:hidden p-1.5 rounded-lg hover:bg-white/5 text-stone-400 hover:text-white"
            title="Sidebar schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Button: New Chat */}
        <div id="side-actions" className="p-4">
          <button
            type="button"
            id="new-chat-btn"
            onClick={() => handleCreateNewSession()}
            className="w-full flex items-center justify-center space-x-2 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-medium py-3 px-4 rounded-full transition-all duration-200 shadow-lg shadow-indigo-900/40 transform hover:-translate-y-0.5 cursor-pointer active:translate-y-0 border border-white/10"
          >
            <Plus className="w-5 h-5" />
            <span className="text-sm">Neuer Chat</span>
          </button>
        </div>

        {/* Recent Session list */}
        <div id="side-recent-section" className="flex-1 overflow-y-auto px-3 py-2 space-y-1">
          <p className="text-xs font-semibold text-stone-500 uppercase tracking-widest px-3 mb-2">Verläufe</p>
          
          {sessions.length === 0 ? (
            <div className="px-3 py-6 text-center">
              <MessageSquare className="w-8 h-8 text-stone-600 mx-auto mb-2 opacity-50" />
              <p className="text-xs text-stone-500">Keine vorherigen Chats vorhanden.</p>
            </div>
          ) : (
            sessions.map((sess) => {
              const sessionPersonality = PRESET_PERSONALITIES.find(p => p.id === sess.personalityId);
              const isActive = sess.id === activeSessionId;
              const isEditing = sess.id === editingSessionId;

              return (
                <div
                  key={sess.id}
                  id={`chat-item-${sess.id}`}
                  onClick={() => {
                    if (!isEditing) {
                      setActiveSessionId(sess.id);
                      setErrorStatus(null);
                      // Close sidebar on mobile & iPad after choosing
                      if (window.innerWidth < 1024) {
                        setSidebarOpen(false);
                      }
                    }
                  }}
                  className={`group relative flex items-center p-3 rounded-xl cursor-pointer transition-all duration-150 border uppercase-none select-none
                    ${isActive 
                      ? "bg-indigo-600/10 border-indigo-500/20 text-indigo-100" 
                      : "border-transparent text-stone-400 hover:bg-white/5 hover:text-stone-200"
                    }`}
                >
                  <span className="text-base mr-2.5 shrink-0">
                    {sessionPersonality?.emoji || "🔮"}
                  </span>

                  <div className="flex-1 min-w-0 pr-6">
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingSessionTitle}
                        onChange={(e) => setEditingSessionTitle(e.target.value)}
                        onBlur={() => handleSaveSessionTitle(sess.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveSessionTitle(sess.id);
                          if (e.key === "Escape") setEditingSessionId(null);
                        }}
                        autoFocus
                        className="w-full bg-stone-950/80 text-white border border-indigo-500 text-xs px-1.5 py-0.5 rounded outline-none"
                      />
                    ) : (
                      <p className="text-xs font-semibold truncate leading-tight">
                        {sess.title}
                      </p>
                    )}
                    <p className="text-[9px] text-stone-500 mt-0.5 font-mono">
                      {new Date(sess.createdAt).toLocaleDateString("de-DE", { month: "short", day: "numeric" })} • {sess.messages.length} Ans.
                    </p>
                  </div>

                  {/* Actions (Rename + Delete) */}
                  {!isEditing && (
                    <div className="absolute right-2 opacity-0 group-hover:opacity-100 flex items-center space-x-1 transition-opacity duration-150">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingSessionId(sess.id);
                          setEditingSessionTitle(sess.title);
                        }}
                        className="p-1 rounded hover:bg-stone-800 text-stone-400 hover:text-indigo-400"
                        title="Titel bearbeiten"
                      >
                        <Settings className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(sess.id, e)}
                        className="p-1 rounded hover:bg-stone-800 text-stone-400 hover:text-rose-400"
                        title="Chat löschen"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Sidebar Footer with system diagnostics */}
        <div id="side-diagnostics" className="p-4 border-t border-white/5 space-y-3.5 bg-black/35 select-none">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-stone-500 font-mono">
              <span className="flex items-center gap-1"><Key className="w-3 h-3 text-indigo-400" /> API Failover Status:</span>
              {(preferences.customKey1 || preferences.customKey2) ? (
                <span className="text-indigo-400 font-medium">Nutzer-Key</span>
              ) : (
                <span className="text-emerald-400 font-medium">Standard</span>
              )}
            </div>

            <div className="p-2.5 rounded-lg bg-stone-900/50 border border-white/5 space-y-1 bg-opacity-70">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-stone-400">Schlüssel #1 Status</span>
                {preferences.customKey1 ? (
                  <span className="text-indigo-400 font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400"></span> Bereit
                  </span>
                ) : (
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> Server Active #1
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-stone-400">Schlüssel #2 Status (Failover)</span>
                {preferences.customKey2 ? (
                  <span className="text-indigo-400 font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse"></span> Bereit
                  </span>
                ) : (
                  <span className="text-amber-500 font-bold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Kein Fallback-Key
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-indigo-600/30 border border-indigo-500/30 flex items-center justify-center text-sm font-semibold text-indigo-300">
                {preferences.userName.substring(0, 2).toUpperCase()}
              </div>
              <div className="truncate pr-1">
                <p className="text-xs font-semibold text-stone-200 truncate leading-snug">{preferences.userName}</p>
                <p className="text-[10px] text-stone-500 truncate leading-none">Nutzerprofil</p>
              </div>
            </div>

            <button
              type="button"
              id="cog-settings-btn"
              onClick={() => setIsSettingsOpen(true)}
              className="p-2 rounded-full hover:bg-white/5 text-stone-400 hover:text-white transition duration-150 shrink-0 cursor-pointer"
              title="Einstellungen & Personalisierung"
            >
              <Settings className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* 2. Main Content Canvas */}
      <main id="main-content-canvas" className="flex-1 flex flex-col relative h-full overflow-hidden">
        
        {/* Gemini fluid animated ambient color glow backgrounds (styled dynamic orbs) */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-30 select-none z-0">
          <div className="absolute -top-48 -left-24 w-96 h-96 sm:w-[500px] sm:h-[500px] rounded-full bg-gradient-to-r from-blue-500 via-purple-500 to-indigo-600 blur-[80px] sm:blur-[120px] animate-gemini-orb-1 opacity-60"></div>
          <div className="absolute -bottom-48 -right-24 w-96 h-96 sm:w-[500px] sm:h-[500px] rounded-full bg-gradient-to-r from-purple-500 via-pink-500 to-amber-500 blur-[80px] sm:blur-[120px] animate-gemini-orb-2 opacity-50"></div>
        </div>
        
        {/* Top Control Bar */}
        <header id="customisation-head" className={`h-16 border-b ${borderClass} flex items-center justify-between px-4 sm:px-6 z-20 shrink-0 bg-opacity-70 backdrop-blur-md`}>
          <div className="flex items-center space-x-3">
            {/* Sidebar Toggle */}
            <button
              type="button"
              id="sidebar-toggle-btn"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-1.5 rounded-lg hover:bg-white/5 text-stone-400 hover:text-white transition duration-150"
              title="Sidebar umschalten"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Persona Selector Pill */}
            <div className="relative">
              <button
                type="button"
                id="personality-pill-btn"
                onClick={() => setShowPersonalityDropdown(!showPersonalityDropdown)}
                className={`flex items-center space-x-2 px-4 py-2 rounded-full transition-all duration-150 text-xs cursor-pointer font-medium shadow border
                  ${isLight 
                    ? "bg-stone-100 border-stone-200 hover:bg-stone-200/55 text-stone-800" 
                    : "bg-white/5 border-white/5 hover:bg-white/10 text-stone-200"
                  }`}
              >
                <span>{activePersonality.emoji}</span>
                <span className="hidden sm:inline font-semibold">{activePersonality.name}</span>
                <span className="sm:hidden font-semibold">{activePersonality.name}</span>
                <ChevronDown className="w-3.5 h-3.5 text-stone-500" />
              </button>

              {/* Persona Selector Dropdown */}
              {showPersonalityDropdown && (
                <div id="persona-dropdown" className="absolute left-0 mt-2 w-64 rounded-2xl border border-white/10 shadow-xl py-2 bg-stone-950/95 backdrop-blur-md z-40 text-stone-200">
                  <div className="px-3 pb-2 mb-1 border-b border-white/5">
                    <p className="text-[10px] font-bold text-stone-500 uppercase tracking-widest leading-none">Wähle Persönlichkeit</p>
                  </div>
                  {PRESET_PERSONALITIES.map(pers => (
                    <button
                      key={pers.id}
                      type="button"
                      onClick={() => {
                        setPreferences(prev => ({ ...prev, personalityId: pers.id }));
                        // If there is an active session, update its preset too to match
                        if (activeSession) {
                          setSessions(prev => prev.map(s => {
                            if (s.id === activeSession.id) {
                              return { ...s, personalityId: pers.id };
                            }
                            return s;
                          }));
                        }
                        setShowPersonalityDropdown(false);
                      }}
                      className={`w-full flex items-start gap-3 px-4 py-2 hover:bg-white/5 text-left transition duration-150
                        ${preferences.personalityId === pers.id ? "bg-white/5 text-indigo-400" : ""}`}
                    >
                      <span className="text-xl mt-0.5 shrink-0">{pers.emoji}</span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-tight">{pers.name}</p>
                        <p className="text-[10px] text-stone-400 leading-snug mt-0.5">{pers.description}</p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Active chat state diagnostic */}
            {activeSession && (
              <span id="chat-badge" className="hidden border border-indigo-500/20 bg-indigo-500/5 text-indigo-400/90 text-[10px] px-2.5 py-1 rounded-full font-mono font-medium sm:block">
                Modus: {activePersonality.displayName}
              </span>
            )}
          </div>

          <div className="flex items-center space-x-3">
            {/* Quick stats / Theme indicators */}
            <span id="speed-indicator" className="text-[10px] text-stone-500 font-mono hidden md:inline-block">
              Latency: <span className="text-emerald-400">Optimiert</span> • Model: <span className="text-indigo-400">Gemini 3.5 Flash</span>
            </span>

            {/* Fast settings shortcuts */}
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="p-2 rounded-full hover:bg-white/5 text-stone-400 hover:text-white transition duration-150 cursor-pointer"
              title="Einstellungen & Personalisierung öffnen"
            >
              <Settings className="w-4.5 h-4.5" />
            </button>
          </div>
        </header>

        {/* 3. Main Body Screen */}
        <div id="conversation-container" className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 relative select-text">
          
          {/* Subtle decoration background lines for premium minimal look */}
          <div className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-indigo-500/5 to-transparent pointer-events-none z-0" />
          <div className="absolute top-1/4 right-1/4 w-96 h-96 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none animate-glow" />

          <div className="max-w-4xl mx-auto h-full flex flex-col justify-between relative z-10">
            
            {/* Case A: Showing welcome screen with options when active chat is empty */}
            {(!activeSession || activeSession.messages.length === 0) ? (
              <div id="welcome-board" className="my-auto py-12 flex flex-col items-center">
                
                {/* Micro Greeting Text (from UI request) */}
                <div className="text-center max-w-2xl mb-12">
                  <span className="text-indigo-400 text-xs font-bold font-mono tracking-widest uppercase bg-indigo-500/5 border border-indigo-500/20 px-3 py-1 rounded-full">
                    Amani GPT KI-ASSISTENT
                  </span>
                  
                  <h2 className="text-4xl sm:text-6xl font-extrabold bg-gradient-to-r from-indigo-400 via-purple-400 to-rose-400 bg-clip-text text-transparent mt-5 mb-4 tracking-tight drop-shadow-sm leading-tight select-none">
                    {preferences.greetingPrefix}, {preferences.userName}
                  </h2>
                  <p className="text-xl sm:text-2xl text-stone-500 font-medium select-none text-balance">
                    Wie kann ich dir heute mit Amani GPT helfen?
                  </p>
                </div>

                {/* Suggestions Grid */}
                <div id="quick-actions-grid" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full select-none">
                  {[
                    {
                      text: "Schreibe eine Dankes-E-Mail an mein Team",
                      subtext: "Elegante Formulierung, Motivation & Dankbarkeit.",
                      emoji: "✉️"
                    },
                    {
                      text: "Plane einen 3-Tage-Trip nach Berlin",
                      subtext: "Hotspots, Kultur, Food & Reise-Route.",
                      emoji: "✈️"
                    },
                    {
                      text: "Erkläre Quantenphysik für Kinder",
                      subtext: "Einfache Analogien, bildhaft & fesselnd.",
                      emoji: "⚛️"
                    },
                    {
                      text: "Hilf mir bei diesem Python Script",
                      subtext: "Fehlerbehebung, Best Practices & Testcode.",
                      emoji: "🐍"
                    }
                  ].map((sug, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleSuggestionClick(sug.text)}
                      className={`p-4 sm:p-5 rounded-2xl text-left transition-all duration-200 pointer group flex flex-col justify-between gap-3 sm:gap-4 shadow-sm h-full ${activeTheme.cardClass}`}
                    >
                      <div className="space-y-2">
                        <span className={`inline-block text-2xl p-2 px-2.5 rounded-xl border bg-opacity-20 ${activeTheme.cardClass}`}>{sug.emoji}</span>
                        <div className="min-w-0">
                          <p className={`text-xs font-semibold leading-snug group-hover:text-indigo-400 transition-colors`}>
                            {sug.text}
                          </p>
                          <p className={`text-[10px] mt-1 line-clamp-2 leading-relaxed ${isLight ? "text-stone-500" : "text-stone-400"}`}>
                            {sug.subtext}
                          </p>
                        </div>
                      </div>
                      <div className={`p-1 px-1.5 rounded-lg text-[9px] self-end mt-auto border leading-none ${isLight ? "bg-stone-100 text-stone-500 border-stone-200" : "bg-stone-950/50 text-stone-400 border-white/5"}`}>
                        ➔
                      </div>
                    </button>
                  ))}
                </div>

                {/* Feature highlight labels */}
                <div id="feature-highlights flex select-none" className="mt-12 flex flex-wrap justify-center gap-4 text-xs text-stone-500 font-mono">
                  <div className="flex items-center gap-1.5"><Key className="w-3.5 h-3.5 text-indigo-400" /> Ausfallsicherer Dual Key</div>
                  <div className="flex items-center gap-1.5"><span>🎨</span> {activeTheme.displayName} Theme</div>
                  <div className="flex items-center gap-1.5"><Brain className="w-3.5 h-3.5 text-purple-400" /> {activePersonality.name} Modus</div>
                </div>

              </div>
            ) : (
              // Case B: Rendering the scrollable message list
              <div id="chat-messages-container" className="space-y-6 w-full pt-2">
                {activeSession.messages.map((msg, index) => {
                  const isUser = msg.role === "user";
                  return (
                    <div
                      key={msg.id || index}
                      id={`msg-bubble-${msg.id}`}
                      className={`flex gap-3 sm:gap-4 md:gap-5 ${isUser ? "justify-end" : "justify-start"}`}
                    >
                      {/* Avatar for AI Assistant (only left panel) */}
                      {!isUser && (
                        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center text-white shrink-0 shadow border border-white/10 mt-1">
                          <span className="text-sm font-bold">A</span>
                        </div>
                      )}

                      {/* Msg Wrap */}
                      <div className="max-w-[85%] sm:max-w-[78%] flex flex-col">
                        
                        {/* Meta info block */}
                        <div className="flex items-center space-x-2 text-[10px] text-stone-500 font-mono mb-1.5 ${isUser ? 'justify-end' : 'justify-start'}">
                          <span>
                            {isUser ? "Du" : (activePersonality.displayName || "Amani GPT")}
                          </span>
                          <span>•</span>
                          <span>
                            {new Date(msg.createdAt).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
                          </span>
                          {!isUser && msg.keyUsed && (
                            <>
                              <span>•</span>
                              <span className="text-indigo-400 font-medium">
                                🗝️ Key {msg.keyUsed} Failover
                              </span>
                            </>
                          )}
                        </div>

                        {/* Speech Bubble text blocks */}
                        <motion.div 
                          initial={!isUser ? {
                            clipPath: "circle(0% at 24px 24px)",
                            opacity: 0,
                            scale: 0.95,
                            y: 4
                          } : { opacity: 0, y: 12, scale: 0.98 }}
                          animate={{
                            clipPath: !isUser ? "circle(150% at 24px 24px)" : undefined,
                            opacity: 1,
                            scale: 1,
                            y: 0
                          }}
                          transition={{
                            type: "spring",
                            stiffness: 95,
                            damping: 15,
                            duration: 0.8
                          }}
                          className={`rounded-2xl px-4 py-3.5 text-sm leading-relaxed border shadow-xs
                            ${isUser 
                              ? `${userBg} border-transparent text-white rounded-tr-xs` 
                              : `${activeTheme.cardClass} rounded-tl-xs`
                            }`}
                        >
                          {/* Inner formatting */}
                          <div className="space-y-2 select-text">
                            {msg.parts.map((p, idx) => {
                              if (p.text) {
                                return (
                                  <div key={idx}>
                                    <MarkdownView text={p.text} />
                                  </div>
                                );
                              }
                              if (p.inlineData) {
                                // Redundant safeguard
                                return (
                                  <div key={idx} className="my-2 max-w-sm rounded-lg overflow-hidden border border-white/10 shadow shadow-black">
                                    <img 
                                      src={`data:${p.inlineData.mimeType};base64,${p.inlineData.data}`} 
                                      alt="Vorschau" 
                                      className="max-h-52 w-auto object-cover hover:scale-105 transition"
                                    />
                                  </div>
                                );
                              }
                              return null;
                            })}
                          </div>
                        </motion.div>

                        {/* Grounding Web Links (Google Search Grounding Results) */}
                        {!isUser && msg.grounding && msg.grounding.length > 0 && (
                          <div className="mt-2.5 p-3 rounded-xl bg-stone-950/50 border border-white/5 text-xs text-stone-300">
                            <p className="font-mono font-bold text-[10px] text-stone-500 uppercase tracking-widest mb-1.5 flex items-center gap-1.5">
                              <ExternalLink className="w-3 h-3 text-indigo-400" /> Quellennachweise & Web-Grounding:
                            </p>
                            <div className="flex flex-col gap-1">
                              {msg.grounding.map((chunk, cIdx) => {
                                const title = chunk.web?.title || chunk.maps?.title || "Quelle";
                                const uri = chunk.web?.uri || chunk.maps?.uri;
                                if (!uri) return null;
                                return (
                                  <a
                                    key={cIdx}
                                    href={uri}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-indigo-400 hover:underline flex items-center gap-1 truncate"
                                  >
                                    <span>•</span> <span className="truncate">{title}</span> ➔
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Interactive Speech Bubbles utilities (Copy, TTS) */}
                        {!isUser && (
                          <div className="flex items-center space-x-3.5 mt-2.5 select-none pl-1">
                            {/* Copy button */}
                            <button
                              type="button"
                              onClick={() => {
                                const pureText = msg.parts.map(p => p.text || "").join(" ");
                                navigator.clipboard.writeText(pureText);
                              }}
                              className="text-stone-500 hover:text-stone-300 flex items-center gap-1 text-[11px] font-mono cursor-pointer"
                              title="Antwort kopieren"
                            >
                              <Copy className="w-3.5 h-3.5" /> Kopieren
                            </button>

                            {/* Voice playback toggle */}
                            <button
                              type="button"
                              onClick={() => handleSpeakText(msg.parts.map(p => p.text || "").join(" "), msg.id)}
                              className="text-stone-500 hover:text-stone-300 flex items-center gap-1 text-[11px] font-mono cursor-pointer"
                              title="Vorlesen umschalten"
                            >
                              {playingMessageId === msg.id ? (
                                <>
                                  <VolumeX className="w-3.5 h-3.5 text-rose-400 animate-bounce" />
                                  <span className="text-rose-400">Vorlesen stoppen</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3.5 h-3.5" />
                                  <span>Vorlesen</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}

                      </div>

                      {/* Avatar for User message */}
                      {isUser && (
                        <div className="w-8 h-8 rounded-xl bg-stone-800 flex items-center justify-center text-stone-300 shrink-0 border border-white/5 mt-1 font-bold">
                          U
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Case: Generating spinner indicator */}
                {isGenerating && (
                  <motion.div 
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="flex gap-3 sm:gap-4 items-center select-none w-full max-w-lg mt-1"
                  >
                    {/* Gemini Liquid Animated Circle/Orb */}
                    <div className="relative shrink-0 w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center">
                      {/* Ambient blur glow orbs in background */}
                      <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#4285f4] via-[#9b51e0] to-[#ff7640] opacity-40 blur-md animate-pulse"></div>
                      
                      {/* Main liquid morphing circle */}
                      <motion.div
                        animate={{
                          borderRadius: [
                            "42% 58% 70% 30% / 45% 45% 55% 55%",
                            "70% 30% 52% 48% / 60% 40% 60% 40%",
                            "42% 58% 70% 30% / 45% 45% 55% 55%"
                          ],
                          rotate: [0, 180, 360],
                          scale: [1, 1.08, 0.95, 1]
                        }}
                        transition={{
                          duration: 5,
                          repeat: Infinity,
                          ease: "easeInOut"
                        }}
                        className="w-full h-full bg-gradient-to-tr from-[#4285f4] via-[#e244b4] to-[#ff7640] p-[2px] shadow-lg shadow-indigo-500/10"
                      >
                        <div className="w-full h-full rounded-full bg-stone-900/90 dark:bg-stone-950/95 flex items-center justify-center backdrop-blur-sm">
                          <Sparkles className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-indigo-300 animate-pulse" />
                        </div>
                      </motion.div>
                    </div>

                    {/* Status thought process texts */}
                    <div className="flex flex-col min-w-0 flex-1 leading-snug">
                      <span className="text-[10px] text-indigo-400 font-bold font-mono tracking-widest uppercase flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping shrink-0"></span>
                        Amani GPT denkt nach...
                      </span>
                      
                      <div className="h-5 overflow-hidden mt-1 relative">
                        <AnimatePresence mode="wait">
                          <motion.p
                            key={thinkingStep}
                            initial={{ y: 12, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            exit={{ y: -12, opacity: 0 }}
                            transition={{ duration: 0.3 }}
                            className={`text-xs sm:text-sm font-semibold truncate ${isLight ? "text-stone-700" : "text-stone-300"}`}
                          >
                            {thinkingStep === 0 && "📥 Verarbeite deine Anfrage..."}
                            {thinkingStep === 1 && "⚡ Rufe Google Gemini API auf..."}
                            {thinkingStep === 2 && "🧠 Synchronisiere Personality-Prompt..."}
                            {thinkingStep === 3 && "✍️ Antworte elegant formulieren..."}
                          </motion.p>
                        </AnimatePresence>
                      </div>
                    </div>
                  </motion.div>
                )}

                {/* Case: General endpoint errors */}
                {errorStatus && (
                  <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex flex-col gap-2 relative">
                    <p className="font-bold font-mono">⚠️ VERBINDUNGSFEHLER:</p>
                    <p className="leading-relaxed">{errorStatus}</p>
                    <button
                      type="button"
                      onClick={() => handleSendMessage()}
                      className="mt-1 self-start bg-rose-500/25 hover:bg-rose-500/35 border border-rose-500/40 text-[10px] py-1 px-3 rounded-full font-mono font-semibold transition cursor-pointer"
                    >
                      ➔ Erneut senden mit Key Rotation
                    </button>
                  </div>
                )}

                {/* Dummy anchor for autoscroll */}
                <div ref={messagesEndRef} />
              </div>
            )}

          </div>
        </div>

        {/* 4. Bottom Input Form Panel */}
        <div id="input-container-dock" className={`p-4 sm:p-6 flex flex-col items-center shrink-0 border-t ${borderClass} z-20`}>
          <div className="max-w-3xl w-full relative">
            
            {/* Display list of current attached images previews */}
            {attachedFiles.length > 0 && (
              <div id="attached-previews" className={`flex flex-wrap gap-2.5 p-3 mb-3.5 rounded-2xl border backdrop-blur shadow-inner ${activeTheme.cardClass}`}>
                {attachedFiles.map((file, fIdx) => (
                  <div key={fIdx} className="relative group rounded-lg overflow-hidden border border-white/10 w-16 h-16 shadow">
                    <img
                      src={`data:${file.mimeType};base64,${file.data}`}
                      alt="Thumbnail Preview"
                      className="w-full h-full object-cover group-hover:scale-105 transition"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveFileAttachment(fIdx)}
                      className="absolute top-0.5 right-0.5 bg-black/75 p-0.5 text-stone-400 hover:text-white rounded-full transition cursor-pointer"
                      title="Bild entfernen"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Input Form Elements wrap */}
            <form
              id="gpt-query-form"
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className={`rounded-[32px] px-6 py-4 flex items-center shadow-2xl border transition duration-200 ${activeTheme.inputClass}`}
            >
              {/* File Attachment invisible input */}
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*"
                multiple
                className="hidden"
              />

              {/* Input text element */}
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Frage Amani GPT etwas..."
                className="flex-1 bg-transparent border-none outline-none text-current placeholder-[#8e9196] text-base"
              />

              {/* Utility shortcuts */}
              <div className="flex items-center space-x-3.5 ml-4 shrink-0">
                {/* 1. Attachment trigger */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-1 px-1.5 border border-transparent rounded-full text-[#8e9196] hover:text-current transition cursor-pointer"
                  title="Bild hochladen (Multimodal)"
                >
                  <ImageIcon className="w-5.5 h-5.5" />
                </button>

                {/* 2. Dictation Mic trigger */}
                <button
                  type="button"
                  onClick={handleToggleRecording}
                  className={`p-1 px-1.5 border border-transparent rounded-full transition cursor-pointer
                    ${isRecording 
                      ? "bg-rose-600/35 border-rose-500 text-rose-400 hover:bg-rose-600/50 animate-pulse" 
                      : "text-[#8e9196] hover:text-current"
                    }`}
                  title={isRecording ? "Sprachaufnahme beenden" : "Sprache-zu-Text diktieren"}
                >
                  {isRecording ? <MicOff className="w-5.5 h-5.5" /> : <Mic className="w-5.5 h-5.5" />}
                </button>

                {/* 3. Send Message Plane submit */}
                <button
                  type="submit"
                  disabled={isGenerating || (!inputText.trim() && attachedFiles.length === 0)}
                  className={`p-2 rounded-full cursor-pointer transition duration-150 flex items-center justify-center
                    ${(!inputText.trim() && attachedFiles.length === 0) || isGenerating
                      ? "text-stone-500/40" 
                      : `${activeTheme.accentText} hover:bg-white/5`
                    }`}
                  title="Anfrage abschicken"
                >
                  <Send className="w-6 h-6 transform rotate-0" />
                </button>
              </div>
            </form>

            <p className="text-[11px] text-[#8e9196] text-center mt-3 select-none leading-relaxed">
              Amani GPT kann Fehler machen. Überprüfe wichtige Informationen.
            </p>
          </div>
        </div>

      </main>

      {/* 3. Deep Setup & Customization Modal Overlay */}
      {isSettingsOpen && (
        <div id="settings-overlay-backdrop" className="fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div 
            id="settings-card-body" 
            className={`w-full max-w-xl rounded-2xl border p-5 sm:p-7 shadow-2xl relative select-none max-h-[92vh] overflow-y-auto transition-all duration-300 ${modalBg} ${modalBorder}`}
          >
            
            {/* Header */}
            <div className={`flex items-center justify-between pb-3.5 border-b mb-6 ${modalHeaderBorder}`}>
              <div className="flex items-center space-x-2.5">
                <Sliders className={`w-5 h-5 ${modalAccentText}`} />
                <h3 className="text-lg font-bold tracking-tight">Einstellungen & Personalisierung</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className={`p-1.5 rounded-lg transition duration-150 cursor-pointer ${isLight ? "hover:bg-stone-200/60 text-stone-500 hover:text-stone-900" : "hover:bg-white/5 text-stone-400 hover:text-white"}`}
                title="Einstellungen schließen"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content Tabs block */}
            <div className="space-y-6">
              
              {/* Profile Config */}
              <div className="space-y-3.5">
                <p className={`text-xs font-bold uppercase tracking-widest flex items-center gap-1.5 ${modalAccentText}`}>
                  <User className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Profil anpassen:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className={`block text-[10px] uppercase font-mono tracking-widest mb-1 ${modalSubtleText}`}>Nutzername</label>
                    <input
                      type="text"
                      className={`w-full rounded-xl px-3.5 py-2 text-xs outline-none font-semibold transition border ${modalInputBg}`}
                      value={preferences.userName}
                      onChange={(e) => setPreferences(prev => ({ ...prev, userName: e.target.value || "Nutzer" }))}
                    />
                  </div>
                  <div>
                    <label className={`block text-[10px] uppercase font-mono tracking-widest mb-1 ${modalSubtleText}`}>Begrüßungsformel</label>
                    <input
                      type="text"
                      className={`w-full rounded-xl px-3.5 py-2 text-xs outline-none font-semibold transition border ${modalInputBg}`}
                      value={preferences.greetingPrefix}
                      onChange={(e) => setPreferences(prev => ({ ...prev, greetingPrefix: e.target.value || "Hallo" }))}
                    />
                  </div>
                </div>
              </div>

              {/* Themes Selector */}
              <div className="space-y-3">
                <p className={`text-xs font-bold uppercase tracking-widest flex items-center gap-1.5 ${modalAccentText}`}>
                  <span>🎨</span> Farb-Themen (Farbe vom Menü):
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {PRESET_THEMES.map(th => {
                    const isSelected = preferences.themeId === th.id;
                    return (
                      <button
                        key={th.id}
                        type="button"
                        onClick={() => setPreferences(prev => ({ ...prev, themeId: th.id }))}
                        className={`p-3 rounded-xl text-left border cursor-pointer flex flex-col gap-0.5 transition-all duration-200
                          ${isSelected
                            ? `${th.accentColor || "bg-indigo-600"} text-white border-transparent shadow shadow-lg font-bold scale-[1.02]`
                            : `border-transparent ${isLight ? "bg-stone-200/50 hover:bg-stone-200/80 text-stone-700" : "bg-stone-900/60 hover:bg-stone-900 text-stone-300 border border-white/5"}`
                          }`}
                      >
                        <span className="text-xs font-bold">{th.displayName}</span>
                        <span className={`text-[9px] uppercase tracking-wider font-mono opacity-80 ${isSelected ? "text-white/80" : "text-stone-500"}`}>{th.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* High Availability API Key rotation policy (Dual Key Fallback) */}
              <div className={`p-4 rounded-xl border space-y-3 ${isLight ? "bg-stone-100/10 border-stone-200" : "bg-indigo-500/5 border-indigo-500/10"}`}>
                <div className="flex items-start gap-2.5">
                  <Key className={`w-4.5 h-4.5 mt-0.5 shrink-0 ${modalAccentText}`} />
                  <div className="min-w-0 font-sans">
                    <p className={`text-xs font-bold leading-tight ${isLight ? "text-stone-800" : "text-indigo-300"}`}>Intelligente API Key-Rotation</p>
                    <p className="text-[10px] text-stone-500 mt-1 leading-relaxed">
                      Definiere hier deine zwei eigenen Gemini API-Schlüssel. Läuft dein primärer Key in ein Ratelimit, schaltet Amani GPT vollautomatisch auf deinen Ersatz-Key um!
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 mt-1">
                  <div>
                    <label className={`block text-[9px] uppercase font-mono tracking-widest mb-1 ${modalSubtleText}`}>Gemini API Key #1 (Primär)</label>
                    <input
                      type="password"
                      placeholder="Trage deinen primären API-Schlüssel ein..."
                      className={`w-full rounded-xl px-3 py-2 text-xs outline-none font-mono transition border ${modalInputBgKeys}`}
                      value={preferences.customKey1}
                      onChange={(e) => setPreferences(prev => ({ ...prev, customKey1: e.target.value }))}
                    />
                  </div>

                  <div>
                    <label className={`block text-[9px] uppercase font-mono tracking-widest mb-1 ${modalSubtleText}`}>Gemini API Key #2 (Backup)</label>
                    <input
                      type="password"
                      placeholder="Ersatz-API-Schlüssel (Optional)..."
                      className={`w-full rounded-xl px-3 py-2 text-xs outline-none font-mono transition border ${modalInputBgKeys}`}
                      value={preferences.customKey2}
                      onChange={(e) => setPreferences(prev => ({ ...prev, customKey2: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              {/* Text to Speech config */}
              <div className="space-y-3">
                <p className={`text-xs font-bold uppercase tracking-widest flex items-center gap-1.5 ${modalAccentText}`}>
                  <Volume2 className="w-3.5 h-3.5" /> Sprachausgabe (TTS-Engine):
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "browser", label: "Browser-Stimme" },
                    { id: "gemini", label: "Gemini Neural" },
                    { id: "none", label: "Deaktiviert" }
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreferences(prev => ({ ...prev, speechEngine: opt.id as any }))}
                      className={`p-2 rounded-xl text-center transition cursor-pointer text-[10px] sm:text-xs font-bold border
                        ${preferences.speechEngine === opt.id
                          ? `${activeTheme.id === "editorial" ? "bg-stone-900 border-black text-white" : "bg-indigo-600/20 border-indigo-500 text-indigo-200"}`
                          : `border-transparent ${isLight ? "bg-stone-200/50 hover:bg-stone-200/80 text-stone-600" : "bg-stone-900/40 hover:bg-stone-900 text-stone-300 border border-white/5"}`
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Voice Selection choices */}
                {preferences.speechEngine === "gemini" && (
                  <div className={`p-3 rounded-xl border flex flex-wrap gap-1.5 items-center ${modalInputBg}`}>
                    <span className={`text-[9px] uppercase tracking-wider font-mono mr-1.5 ${modalSubtleText}`}>Stimmen:</span>
                    {["Kore", "Puck", "Charon", "Fenrir", "Zephyr"].map(vo => (
                      <button
                        key={vo}
                        type="button"
                        onClick={() => setPreferences(prev => ({ ...prev, selectedVoice: vo }))}
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer border
                          ${preferences.selectedVoice === vo
                            ? "bg-indigo-600 border-indigo-500 text-white"
                            : `border-transparent ${isLight ? "bg-stone-200 text-stone-700 hover:bg-stone-300" : "bg-stone-950 text-stone-400 hover:text-white"}`
                          }`}
                      >
                        {vo}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Custom Instructions */}
              <div>
                <label className={`block text-xs font-bold uppercase tracking-widest mb-1.5 flex items-center gap-1.5 ${modalAccentText}`}>
                  <Brain className="w-3.5 h-3.5" /> KI-Temperatur (Kreativität):
                </label>
                <div className="flex items-center space-x-3.5">
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    value={preferences.temperature}
                    onChange={(e) => setPreferences(prev => ({ ...prev, temperature: parseFloat(e.target.value) }))}
                    className="flex-1 accent-indigo-500 cursor-pointer h-1 bg-stone-700 rounded-lg appearance-none"
                  />
                  <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded border shadow-inner ${modalInputBg}`}>
                    {preferences.temperature}
                  </span>
                </div>
                <div className="flex justify-between text-[9px] text-stone-500 mt-1 font-mono uppercase tracking-wider">
                  <span>Präzise (0.0)</span>
                  <span>Ausgeglichen</span>
                  <span>Kreativ (1.0)</span>
                </div>
              </div>

            </div>

            {/* Reset option / Save controls */}
            <div className={`mt-6 pt-4 border-t flex items-center justify-between ${modalHeaderBorder}`}>
              <button
                type="button"
                onClick={handleClearAllHistory}
                className="flex items-center gap-1 text-xs text-rose-500 hover:text-rose-400 font-bold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Verlauf löschen
              </button>

              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className={`text-xs font-bold py-2 px-5 rounded-full cursor-pointer transition shadow-md
                  ${isLight 
                    ? "bg-stone-900 hover:bg-stone-800 text-white" 
                    : "bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-900/35"
                  }`}
              >
                Speichern & Schließen
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
