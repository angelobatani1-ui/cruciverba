import express from "express";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  app.use(express.json());

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  // API endpoint for generating crossword clues in Italian
  app.post("/api/generate-clues", async (req, res) => {
    try {
      const { words } = req.body;
      if (!Array.isArray(words) || words.length === 0) {
        return res.status(400).json({ error: "Nessuna parola fornita." });
      }

      const wordListStr = words
        .map((w: any) => `${w.word} (${w.direction === "H" ? "Orizzontale" : "Verticale"}, num: ${w.number}, lungh: ${w.word.length})`)
        .join("\n");

      const prompt = `Sei un esperto enigmista italiano. Per ciascuna delle seguenti parole inserite in un cruciverba, genera una definizione enigmistica o classica in italiano intelligente, stimolante e appropriata per un cruciverba tradizionale (senza spoilerare la parola, usa giochi di parole, sinonimi o descrizioni acute).
Elenco parole posizionate:
${wordListStr}

Restituisci un array JSON in cui ogni oggetto contiene:
- "word": la parola esatta maiuscola
- "number": il numero corrispondente nello schema (numero intero)
- "direction": "H" oppure "V"
- "clue": la definizione in italiano elegante e concisa
`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                word: { type: Type.STRING },
                number: { type: Type.INTEGER },
                direction: { type: Type.STRING },
                clue: { type: Type.STRING }
              },
              required: ["word", "number", "direction", "clue"]
            }
          }
        }
      });

      const text = response.text || "[]";
      const clues = JSON.parse(text);
      res.json({ clues });
    } catch (error: any) {
      console.error("Gemini API error:", error);
      res.status(500).json({ error: error.message || "Errore nella generazione delle definizioni." });
    }
  });

  // Vite middleware for development
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' ? {} : false },
    appType: "spa",
  });

  app.use(vite.middlewares);

  const port = 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${port}`);
  });
}

startServer();
