/**
 * Memory service - menyimpan riwayat percakapan per sessionId.
 *
 * CATATAN KRITIS (lihat README bagian "Keterbatasan"):
 * Implementasi ini memakai Map() di memory proses Node. Artinya:
 * - Hilang total saat server restart/crash (tidak persisten).
 * - TIDAK akan konsisten jika API dijalankan multi-instance/cluster/load balancer,
 *   karena setiap instance punya Map sendiri-sendiri.
 * - Tidak ada batas jumlah session -> potensi memory leak kalau dibiarkan di
 *   production tanpa TTL/cleanup.
 * Untuk production, ganti dengan Redis/DB (lihat catatan di README).
 */

const store = new Map(); // sessionId -> { history: [...], lastActiveAt }
const MAX_TURNS = 10; // batas jumlah giliran (user+model) yang disimpan, demi kontrol token cost
const SESSION_TTL_MS = 30 * 60 * 1000; // 30 menit tidak aktif -> dianggap basi

function pruneExpired() {
  const now = Date.now();
  for (const [id, session] of store.entries()) {
    if (now - session.lastActiveAt > SESSION_TTL_MS) {
      store.delete(id);
    }
  }
}

export function getHistory(sessionId) {
  pruneExpired();
  const session = store.get(sessionId);
  return session ? session.history : [];
}

export function appendTurn(sessionId, userParts, modelText) {
  pruneExpired();
  const session = store.get(sessionId) || { history: [], lastActiveAt: Date.now() };

  session.history.push({ role: "user", parts: userParts });
  session.history.push({ role: "model", parts: [{ text: modelText }] });

  // Pangkas riwayat lama agar payload ke Gemini tidak terus membesar.
  const maxItems = MAX_TURNS * 2;
  if (session.history.length > maxItems) {
    session.history = session.history.slice(session.history.length - maxItems);
  }

  session.lastActiveAt = Date.now();
  store.set(sessionId, session);
}

export function clearSession(sessionId) {
  return store.delete(sessionId);
}
