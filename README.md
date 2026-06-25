# NutriChat API — Chatbot Multimodal berbasis Gemini 2.5 Flash + ExpressJS

## 1. Use Case yang dipilih

**NutriChat** — asisten gaya hidup sehat & nutrisi, dipilih karena domain ini secara natural
membutuhkan dukungan multimodal: pengguna ingin kirim foto makanan, dokumen hasil cek
kesehatan, atau cerita lewat audio — bukan cuma teks.

**Parameter kreatif yang ditentukan:**

| Parameter | Pilihan | Alasan |
|---|---|---|
| Gaya bahasa | Santai, ramah, bukan medis-kaku | Domain kesehatan sering terasa menakutkan/formal; gaya santai menurunkan friksi |
| Domain pengetahuan | Nutrisi & gaya hidup (bukan diagnosis) | Membatasi tanggung jawab & risiko (lihat bagian kritis) |
| Fitur memory | Riwayat percakapan per `sessionId`, max 10 giliran | Supaya rekomendasi konsisten (mis. ingat alergi yang disebut sebelumnya) |
| Fitur tambahan | Multimodal: teks, gambar, dokumen, audio | Sesuai requirement tugas |
| Parameter model | `temperature 0.6`, `topP 0.9`, `maxOutputTokens 1024` | Balance antara natural vs faktual untuk topik kesehatan |

## 2. Arsitektur & alasan setiap langkah

```
Client (Postman) ──HTTP──▶ Express Server ──▶ Gemini 2.5 Flash API
                              │
                              ├─ multer (parsing file upload, in-memory buffer)
                              ├─ memoryService (riwayat percakapan per sessionId)
                              └─ geminiService (membangun "parts" multimodal + call API)
```

### Langkah 1 — `server.js`: entrypoint Express
Menyiapkan middleware dasar (`cors`, `express.json`), mount semua route di bawah
prefix `/api/chat`, dan **error handler global** khusus untuk error `multer`
(misalnya file kebesaran atau tipe file ditolak) supaya client mendapat pesan
error yang jelas, bukan crash 500 generik.

### Langkah 2 — `src/config/gemini.js`: inisialisasi client & parameter
Client `GoogleGenAI` dibuat **sekali** sebagai singleton (bukan per-request) agar
tidak ada overhead re-inisialisasi. Di sini juga didefinisikan `GENERATION_CONFIG`
(parameter kreatif model) dan `SYSTEM_INSTRUCTION` (persona + batasan tanggung
jawab bot — termasuk larangan mendiagnosis).

### Langkah 3 — `src/middleware/upload.js`: validasi file masuk
Tiga instance `multer` berbeda (`uploadImage`, `uploadDocument`, `uploadAudio`),
masing-masing dengan **whitelist mimetype** sendiri. Ini sengaja dipisah per
kategori (bukan satu middleware generik) supaya endpoint `/image` menolak file
audio yang nyasar, dan sebaliknya — validasi lebih ketat di level routing.

### Langkah 4 — `src/services/memoryService.js`: memory percakapan
Map in-memory `sessionId -> history[]`. Setiap giliran (`user` + `model`)
disimpan, dengan pemangkasan otomatis (`MAX_TURNS=10`) dan TTL 30 menit supaya
tidak membengkak tanpa batas.

### Langkah 5 — `src/services/geminiService.js`: jantung integrasi Gemini
1. `buildUserParts` mengonversi `prompt` (teks) dan/atau `file` (buffer →
   base64 `inlineData`) menjadi format `parts` yang dipahami Gemini.
2. Riwayat dari `memoryService` digabung di depan giliran baru → `contents`.
3. Panggil `genAI.models.generateContent()` dengan `model: gemini-2.5-flash`,
   menyisipkan `systemInstruction` dan parameter kreatif.
4. Simpan balasan model ke memory, lalu kembalikan teks + metadata penggunaan
   token (`usageMetadata`) — berguna untuk monitoring biaya.

### Langkah 6 — `src/controllers/chatController.js`: orkestrasi request/response
Satu handler generik (`handleChat`) dipakai ulang oleh keempat endpoint karena
logikanya identik — perbedaan tipe file ditangani di layer middleware/route,
bukan di controller (DRY).

### Langkah 7 — `src/routes/chatRoutes.js`: pemetaan endpoint
```
POST   /api/chat/text       body JSON: { prompt, sessionId? }
POST   /api/chat/image      multipart/form-data: file=<gambar>, prompt, sessionId?
POST   /api/chat/document   multipart/form-data: file=<pdf/txt>, prompt, sessionId?
POST   /api/chat/audio      multipart/form-data: file=<mp3/wav/ogg>, prompt, sessionId?
DELETE /api/chat/session/:sessionId   reset riwayat percakapan
```

## 3. Cara menjalankan & testing dengan Postman

```bash
npm install
cp .env.example .env       # lalu isi GEMINI_API_KEY
npm start
```

**Contoh request teks (Postman, Body → raw → JSON):**
```json
POST http://localhost:3000/api/chat/text
{
  "prompt": "Aku baru olahraga lari 30 menit, enaknya makan apa setelah ini?",
  "sessionId": "user-123"
}
```

**Contoh request gambar (Postman, Body → form-data):**
```
POST http://localhost:3000/api/chat/image
file     : [pilih file .jpg/.png]   (type: File)
prompt   : "Ini makanan apa, sehat ga?"
sessionId: "user-123"
```
Pola yang sama berlaku untuk `/document` (PDF/TXT) dan `/audio` (MP3/WAV/OGG).

## 4. Analisis kritis & keterbatasan (jangan diabaikan sebelum "production-ready")

Beberapa hal di desain ini **bekerja untuk demo/tugas, tapi punya kelemahan nyata**
yang sengaja saya tandai daripada disembunyikan:

1. **Memory in-memory (Map) bukan solusi production.** Hilang saat restart,
   tidak konsisten di multi-instance/load balancer. Untuk produksi: Redis atau
   tabel DB dengan TTL.
2. **Tidak ada autentikasi/rate limiting.** Siapapun yang tahu URL bisa memanggil
   endpoint berulang-ulang dan membebani kuota/biaya Gemini API. Perlu API key
   internal, JWT, atau setidaknya `express-rate-limit` sebelum dipakai publik.
3. **File dikirim sebagai inline base64**, bukan via Gemini File API. Ini
   sederhana tapi **tidak efisien untuk file besar** (base64 menambah ~33%
   ukuran payload, dan ada batas inline request ~20MB di sisi Gemini). Untuk
   file besar/banyak dipakai ulang, sebaiknya upload ke File API dulu lalu
   referensikan `fileUri`.
4. **Validasi mimetype dari `multer` mengandalkan header `Content-Type` yang
   dikirim client** — ini bisa dipalsukan. Untuk keamanan lebih tinggi perlu
   deteksi tipe file dari magic bytes (mis. paket `file-type`), bukan cuma
   percaya header.
5. **Sistem instruction melarang diagnosis, tapi tidak ada guardrail teknis
   yang memverifikasi kepatuhan itu** — sepenuhnya bergantung pada model
   mengikuti instruksi. Untuk domain kesehatan yang lebih serius, idealnya ada
   layer moderasi/keyword-filter tambahan sebelum respons dikirim ke pengguna.
6. **Tidak ada streaming response.** Untuk UX chatbot yang lebih responsif
   (terutama kalau `maxOutputTokens` dinaikkan), sebaiknya pakai
   `generateContentStream` dan kirim ke client via SSE/WebSocket.
7. **Versi paket `@google/genai` di `package.json` bersifat indikatif** — cek
   versi terbaru di npm sebelum `npm install` di lingkungan nyata, karena SDK
   resmi Google ini berkembang cepat dan signature API bisa berubah antar
   versi minor.

Poin di atas bukan untuk menyepelekan desainnya, tapi karena soal eksplisit
minta middleware yang menjembatani client-Gemini — kelemahan-kelemahan di atas
adalah hal pertama yang akan dipertanyakan reviewer/dosen yang teliti, jadi
lebih baik sudah disadari dari awal daripada baru terungkap saat demo.
