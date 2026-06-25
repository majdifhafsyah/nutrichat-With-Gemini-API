import multer from "multer";

// Disimpan di memory (buffer), bukan disk -> langsung dikonversi ke base64
// untuk dikirim ke Gemini. Cocok untuk file kecil-menengah; untuk file besar
// (>20MB) sebaiknya pakai Gemini File API, bukan inline base64 (lihat README).
const storage = multer.memoryStorage();

const ALLOWED_MIME = {
  image: ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"],
  document: ["application/pdf", "text/plain"],
  audio: ["audio/mpeg", "audio/mp3", "audio/wav", "audio/x-wav", "audio/ogg"],
};

function fileFilterFactory(category) {
  return (req, file, cb) => {
    const allowed = ALLOWED_MIME[category];
    if (!allowed.includes(file.mimetype)) {
      return cb(
        new Error(
          `Tipe file '${file.mimetype}' tidak didukung untuk kategori '${category}'. ` +
            `Yang didukung: ${allowed.join(", ")}`
        )
      );
    }
    cb(null, true);
  };
}

const limits = {
  // Batas 15MB per file. Ini batas aplikasi kita, BUKAN batas Gemini.
  // Gemini sendiri membatasi total request inline ~20MB (lihat README catatan kritis).
  fileSize: 15 * 1024 * 1024,
};

export const uploadImage = multer({
  storage,
  limits,
  fileFilter: fileFilterFactory("image"),
});

export const uploadDocument = multer({
  storage,
  limits,
  fileFilter: fileFilterFactory("document"),
});

export const uploadAudio = multer({
  storage,
  limits,
  fileFilter: fileFilterFactory("audio"),
});
