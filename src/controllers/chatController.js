import { generateChatResponse } from "../services/geminiService.js";
import { clearSession } from "../services/memoryService.js";

/**
 * Handler generik dipakai oleh ke-4 endpoint (text/image/document/audio).
 * Bedanya hanya di middleware multer pada route (lihat routes/chatRoutes.js)
 * yang menentukan apakah req.file terisi atau tidak.
 */
export async function handleChat(req, res) {
  try {
    const { prompt, sessionId } = req.body;
    const file = req.file; // undefined kalau endpoint text-only

    if (!prompt && !file) {
      return res.status(400).json({
        error: "Body harus berisi 'prompt' (teks) dan/atau melampirkan 'file'.",
      });
    }

    const result = await generateChatResponse({
      sessionId,
      promptText: prompt,
      file,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    console.error("[handleChat] Error:", err.message);
    return res.status(500).json({
      success: false,
      error: err.message || "Terjadi kesalahan internal.",
    });
  }
}

export function handleClearSession(req, res) {
  const { sessionId } = req.params;
  const deleted = clearSession(sessionId);
  return res.status(200).json({
    success: true,
    cleared: deleted,
  });
}
