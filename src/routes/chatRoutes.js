import { Router } from "express";
import { uploadImage, uploadDocument, uploadAudio } from "../middleware/upload.js";
import { handleChat, handleClearSession } from "../controllers/chatController.js";

const router = Router();

// 1) Teks biasa - tidak perlu multer, body JSON murni: { prompt, sessionId }
router.post("/text", handleChat);

// 2) Gambar - multipart/form-data, field file bernama "file" + field teks "prompt"
router.post("/image", uploadImage.single("file"), handleChat);

// 3) Dokumen (PDF/TXT) - multipart/form-data, field "file"
router.post("/document", uploadDocument.single("file"), handleChat);

// 4) Audio (MP3/WAV/OGG) - multipart/form-data, field "file"
router.post("/audio", uploadAudio.single("file"), handleChat);

// Utility: hapus riwayat percakapan suatu session (reset memory)
router.delete("/session/:sessionId", handleClearSession);

export default router;
