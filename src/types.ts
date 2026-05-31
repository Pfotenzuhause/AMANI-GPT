export interface FileAttachment {
  name: string;
  mimeType: string;
  data: string; // Base64 representation without scheme prefix
  size?: number;
}

export interface ChatPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface MessageId {
  id: string;
}

export interface Message {
  id: string;
  role: "user" | "model";
  parts: ChatPart[];
  createdAt: number;
  keyUsed?: number;
  grounding?: any[];
  audioBase64?: string;
}

export interface Personality {
  id: string;
  name: string;
  displayName: string;
  description: string;
  systemInstruction: string;
  emoji: string;
}

export interface AmaniTheme {
  id: string;
  name: string;
  displayName: string;
  class: string; // CSS helper or class lists
  bgClass: string;
  sidebarClass: string;
  cardClass: string;
  inputClass: string;
  accentColor: string;
  accentText: string;
  glowClass: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  personalityId: string;
  temperature: number;
  customKey1?: string;
  customKey2?: string;
}

export interface AppPreferences {
  userName: string;
  greetingPrefix: string;
  themeId: string;
  personalityId: string;
  speechEngine: "browser" | "gemini" | "none";
  selectedVoice: string; // For browser SpeechSynthesis or Gemini TTS
  temperature: number;
  customKey1: string;
  customKey2: string;
}
