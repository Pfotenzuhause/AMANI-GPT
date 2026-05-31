import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Modality } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Set up JSON parsing with extra generous limit for high-resolution images & PDFs
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

/**
 * Execute an operation with high-availability dual-key rotation.
 * Rotates between Primary (Key 1) and Secondary (Key 2) if quota is depleted or error occurs.
 */
async function runWithKeyRotation<T>(
  customKey1: string | undefined,
  customKey2: string | undefined,
  operation: (ai: GoogleGenAI, keyIndex: number) => Promise<T>
): Promise<{ data: T; keyIndexUsed: number }> {
  // Use custom user-supplied keys if provided, otherwise fall back to environment variables
  const key1 = customKey1 || process.env.GEMINI_API_KEY_1 || process.env.GEMINI_API_KEY;
  const key2 = customKey2 || process.env.GEMINI_API_KEY_2;

  const activeKeys = [key1, key2].map(k => k?.trim()).filter((k): k is string => !!k);

  if (activeKeys.length === 0) {
    throw new Error(
      "Keine Gemini API-Schlüssel verfügbar. Bitte füge einen oder zwei API-Schlüssel in den Einstellungen oder in der .env-Datei hinzu."
    );
  }

  const errors: string[] = [];
  
  for (let i = 0; i < activeKeys.length; i++) {
    const key = activeKeys[i];
    try {
      console.log(`[Amani GPT] Sende Anfrage mit API-Schlüssel #${i + 1}/${activeKeys.length}`);
      
      const ai = new GoogleGenAI({
        apiKey: key,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      const data = await operation(ai, i + 1);
      
      return {
        data,
        keyIndexUsed: i + 1
      };
    } catch (error: any) {
      const errorMessage = error?.message || String(error);
      console.warn(`[Amani GPT] Fehler mit Schlüssel #${i + 1}:`, errorMessage);
      errors.push(`Schlüssel #${i + 1} fehlgeschlagen: ${errorMessage}`);
      
      // If this is the last available key, raise an error
      if (i === activeKeys.length - 1) {
        throw new Error(
          `Alle verfügbaren API-Schlüssel sind fehlgeschlagen:\n${errors.join("\n")}`
        );
      }
      
      console.log(`[Amani GPT] Schlüssel #${i + 1} erschöpft oder ungültig. Automatische Ausweichlösung auf Schlüssel #${i + 2}...`);
    }
  }

  throw new Error("Unerwarteter Fehler im Rotations-Algorithmus.");
}

// 1. Health check route
app.get("/api/health", (req, res) => {
  res.json({ status: "Amani GPT Server is running beautifully" });
});

// 2. Chat completion with fallback
app.post("/api/chat", async (req, res) => {
  try {
    const { 
      messages, 
      systemInstruction, 
      temperature, 
      customKey1, 
      customKey2,
      personalityName
    } = req.body;

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Sitzungsverlauf 'messages' fehlt oder ist kein Array" });
    }

    // Format chat contents for the SDK
    const formattedContents = messages.map((m: any) => {
      const parts = (m.parts || []).map((p: any) => {
        if (p.text) {
          return { text: p.text };
        } else if (p.inlineData) {
          return {
            inlineData: {
              mimeType: p.inlineData.mimeType,
              data: p.inlineData.data // base64 payload without data:image... scheme
            }
          };
        }
        return { text: "" };
      });

      return {
        role: m.role === "user" ? "user" : "model",
        parts
      };
    });

    // Execute the model query with dual-key rotation
    const resultWithRotation = await runWithKeyRotation(
      customKey1,
      customKey2,
      async (ai, keyIdx) => {
        // We use gemini-3.5-flash as it is fast, free, and robust for multimodal inputs
        const response = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents: formattedContents,
          config: {
            systemInstruction: systemInstruction || "Du bist Amani GPT, eine fortschrittliche und intuitive KI-Assistentin.",
            temperature: typeof temperature === "number" ? temperature : 0.7,
          }
        });
        
        return response;
      }
    );

    const apiResponse = resultWithRotation.data;
    const textOutput = apiResponse.text || "";
    
    // Extract search or maps grounding if available
    const webSearchChunks = apiResponse.candidates?.[0]?.groundingMetadata?.groundingChunks || [];

    res.json({
      text: textOutput,
      keyUsed: resultWithRotation.keyIndexUsed,
      grounding: webSearchChunks,
      personalityUsed: personalityName || "Standard"
    });

  } catch (error: any) {
    console.error("[Amani GPT Error]:", error);
    res.status(500).json({ 
      error: error.message || "Interner Serverfehler während der GPT-Anfrage." 
    });
  }
});

// 3. Audio generation (Text-To-Speech)
app.post("/api/speech", async (req, res) => {
  try {
    const { text, voice, customKey1, customKey2 } = req.body;
    
    if (!text) {
      return res.status(400).json({ error: "Text für Sprachausgabe fehlt." });
    }

    const voiceName = voice || "Kore"; // Prebuilt choices: 'Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'

    const resultWithRotation = await runWithKeyRotation(
      customKey1,
      customKey2,
      async (ai) => {
        const response = await ai.models.generateContent({
          model: "gemini-3.1-flash-tts-preview",
          contents: [{ parts: [{ text: text }] }],
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        });
        return response;
      }
    );

    const base64Audio = resultWithRotation.data.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      return res.status(500).json({ error: "Keine Audio-Daten vom Gemini-Modell generiert." });
    }

    res.json({
      audio: base64Audio,
      keyUsed: resultWithRotation.keyIndexUsed
    });

  } catch (error: any) {
    console.error("[Amani GPT Speech Error]:", error);
    res.status(500).json({ 
      error: error.message || "Fehler bei der Audio-Generierung." 
    });
  }
});

// Vite Middleware & SPA serving
async function setupFrontend() {
  if (process.env.NODE_ENV !== "production") {
    console.log("[Amani GPT] Dev-Modus: Binde Live Vite-Middleware ein...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("[Amani GPT] Produktionsmodus: Serviere statische Dateien aus /dist...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Amani GPT] Server läuft wunderschön unter http://0.0.0.0:${PORT}`);
  });
}

setupFrontend();
