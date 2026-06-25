import { genAI, MODEL_NAME, GENERATION_CONFIG, SYSTEM_INSTRUCTION } from "../config/gemini.js";
import { getHistory, appendTurn } from "./memoryService.js";

/**
 * Bangun array "parts" untuk satu giliran user, terdiri dari teks (opsional)
 * dan satu file (opsional) dalam bentuk inlineData base64.
 */
function buildUserParts({ promptText, file }) {
  const parts = [];

  if (promptText && promptText.trim().length > 0) {
    parts.push({ text: promptText.trim() });
  }

  if (file) {
    parts.push({
      inlineData: {
        mimeType: file.mimetype,
        data: file.buffer.toString("base64"),
      },
    });
  }

  if (parts.length === 0) {
    throw new Error("Request harus mengandung minimal teks atau file.");
  }

  return parts;
}

/**
 * Fungsi utama: kirim satu giliran percakapan ke Gemini 2.5 Flash,
 * sambil menyisipkan riwayat (memory) sebelumnya jika ada sessionId.
 */
export async function generateChatResponse({ sessionId, promptText, file }) {
  const userParts = buildUserParts({ promptText, file });

  const history = sessionId ? getHistory(sessionId) : [];
  const contents = [...history, { role: "user", parts: userParts }];

  const response = await genAI.models.generateContent({
    model: MODEL_NAME,
    contents,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      ...GENERATION_CONFIG,
    },
  });

  const text = response.text ?? "(Model tidak mengembalikan teks)";

  if (sessionId) {
    appendTurn(sessionId, userParts, text);
  }

  return {
    reply: text,
    model: MODEL_NAME,
    sessionId: sessionId || null,
    usage: response.usageMetadata || null,
  };
}
