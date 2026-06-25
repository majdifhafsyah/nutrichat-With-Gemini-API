import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import chatRoutes from "./src/routes/chatRoutes.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "2mb" })); // body teks biasa (tanpa file) cukup kecil
app.use(express.urlencoded({ extended: true }));

// Sajikan front-end statis (public/index.html, css, js) di "/".
// Karena front-end & API disajikan dari origin yang sama, kita aman dari
// masalah CORS saat fetch() dipanggil dari browser.
app.use(express.static(path.join(__dirname, "public")));

// Health check sederhana - dipindah ke /api/health supaya "/" bisa dipakai
// untuk index.html front-end.
app.get("/api/health", (req, res) => {
  res.json({
    name: "NutriChat API",
    status: "ok",
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  });
});

app.use("/api/chat", chatRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, error: "Endpoint tidak ditemukan." });
});

// Error handler global - menangkap error dari multer (misal file kebesaran,
// tipe file ditolak) maupun error tak terduga lainnya.
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ success: false, error: `Upload error: ${err.message}` });
  }
  if (err) {
    console.error("[Global error handler]", err);
    return res.status(500).json({ success: false, error: err.message || "Internal server error" });
  }
  next();
});

app.listen(PORT, () => {
  console.log(`NutriChat API berjalan di http://localhost:${PORT}`);
});
