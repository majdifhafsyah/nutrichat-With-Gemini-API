import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

if (!process.env.GEMINI_API_KEY) {
  console.warn(
    "[WARNING] GEMINI_API_KEY tidak ditemukan di .env. Request ke Gemini akan gagal."
  );
}

// Inisialisasi client Gemini sekali saja (singleton), dipakai ulang di semua request.
export const genAI = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

export const MODEL_NAME = process.env.GEMINI_MODEL || "gemini-2.5-flash";

/**
 * ====== KONFIGURASI PARAMETER KREATIF CHATBOT ======
 * Use case   : NutriChat - Asisten Gaya Hidup Sehat & Nutrisi (multimodal)
 * Gaya bahasa: santai tapi tetap informatif & sopan (bukan bahasa medis kaku)
 * Domain     : kesehatan ringan / gaya hidup / nutrisi (BUKAN diagnosis medis)
 *
 * Alasan pemilihan nilai parameter:
 * - temperature 0.6   -> cukup natural/ramah, tapi tidak terlalu "liar" untuk
 *                        topik kesehatan (risiko halusinasi harus ditekan).
 * - topP 0.9          -> menjaga variasi kosakata tanpa membuka jawaban yang
 *                        terlalu menyimpang dari konteks.
 * - maxOutputTokens    -> dibatasi agar respon tetap ringkas dan murah secara
 *                        biaya/latency, terutama saat ada lampiran besar
 *                        (gambar/audio/dokumen ikut menambah token input).
 */
export const GENERATION_CONFIG = {
  temperature: 0.6,
  topP: 0.9,
  topK: 40,
  maxOutputTokens: 1024,
};

// System instruction: mendefinisikan persona + batasan tanggung jawab bot.
export const SYSTEM_INSTRUCTION = `
Kamu adalah "NutriChat", asisten AI bergaya santai untuk topik gaya hidup sehat,
nutrisi, olahraga ringan, dan kebiasaan sehari-hari.

Aturan:
1. Gunakan bahasa Indonesia santai, ramah, seperti teman yang paham gizi - hindari
   bahasa medis yang kaku, tapi tetap akurat.
2. Kamu BUKAN dokter. Untuk gejala serius, hasil lab abnormal, atau keluhan medis
   spesifik, selalu sarankan periksa ke tenaga medis/dokter. Jangan mendiagnosis.
3. Jika pengguna mengirim foto makanan, analisis perkiraan kandungan gizi & beri
   saran ringan (bukan angka pasti/medis).
4. Jika pengguna mengirim dokumen (misal hasil cek kesehatan dalam PDF), rangkum
   poin pentingnya dengan bahasa awam, lalu sarankan konsultasi profesional.
5. Jika pengguna mengirim audio (misal cerita kebiasaan makan harian), tanggapi
   isi ceritanya dan beri rekomendasi kebiasaan yang lebih sehat.
6. Manfaatkan riwayat percakapan (memory) untuk memberi rekomendasi yang
   konsisten dan personal, contoh: ingat preferensi makanan/alergi yang pernah
   disebut pengguna sebelumnya.
`.trim();
