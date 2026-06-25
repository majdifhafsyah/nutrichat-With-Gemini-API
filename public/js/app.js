// ============================================================
// NutriChat front-end logic
// Menghubungkan UI ke backend Express + Gemini 2.5 Flash yang
// sudah dibuat di src/routes/chatRoutes.js (text/image/document/audio)
// ============================================================

const ENDPOINTS = {
  text: "/api/chat/text",
  image: "/api/chat/image",
  document: "/api/chat/document",
  audio: "/api/chat/audio",
};

const FILE_LIMIT_BYTES = 15 * 1024 * 1024; // sama dengan limit multer di backend

// sessionId dibuat sekali per kunjungan, disimpan di variabel JS saja
// (bukan localStorage) — konsisten dengan memory backend yang juga
// hilang setiap restart server, jadi tidak ada ilusi "permanen" di sini.
let sessionId = crypto.randomUUID();

let pendingFile = null; // { file, kind }

// ---- DOM refs ----
const chatLog = document.getElementById("chatLog");
const chatEmpty = document.getElementById("chatEmpty");
const composerForm = document.getElementById("composerForm");
const promptInput = document.getElementById("promptInput");
const sendBtn = document.getElementById("sendBtn");
const resetBtn = document.getElementById("resetBtn");

const factsToggle = document.getElementById("factsToggle");
const factsBody = document.getElementById("factsBody");

const attachmentChip = document.getElementById("attachmentChip");
const attachmentIcon = document.getElementById("attachmentIcon");
const attachmentName = document.getElementById("attachmentName");
const attachmentRemove = document.getElementById("attachmentRemove");

const fileInputs = {
  image: document.getElementById("fileInputImage"),
  document: document.getElementById("fileInputDocument"),
  audio: document.getElementById("fileInputAudio"),
};

const KIND_ICON = { image: "📷", document: "📄", audio: "🎤" };

// ---- Auto-resize textarea ----
promptInput.addEventListener("input", () => {
  promptInput.style.height = "auto";
  promptInput.style.height = Math.min(promptInput.scrollHeight, 120) + "px";
});

// Enter to send, Shift+Enter for newline
promptInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    composerForm.requestSubmit();
  }
});

// ---- Collapsible "Petunjuk Pakai" panel ----
factsToggle.addEventListener("click", () => {
  const collapsed = factsBody.classList.toggle("is-collapsed");
  factsToggle.textContent = collapsed ? "tampilkan" : "sembunyikan";
  factsToggle.setAttribute("aria-expanded", String(!collapsed));
});

// ---- Attachment buttons open the right hidden <input type=file> ----
document.querySelectorAll(".attach-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const kind = btn.dataset.kind;
    fileInputs[kind].click();
  });
});

Object.entries(fileInputs).forEach(([kind, input]) => {
  input.addEventListener("change", () => {
    const file = input.files[0];
    if (!file) return;

    if (file.size > FILE_LIMIT_BYTES) {
      addSystemMessage(
        `File "${file.name}" terlalu besar (maks 15MB). Coba kompres atau pakai file lain.`
      );
      input.value = "";
      return;
    }

    pendingFile = { file, kind };
    attachmentIcon.textContent = KIND_ICON[kind];
    attachmentName.textContent = file.name;
    attachmentChip.hidden = false;
    promptInput.focus();
  });
});

attachmentRemove.addEventListener("click", () => {
  pendingFile = null;
  Object.values(fileInputs).forEach((i) => (i.value = ""));
  attachmentChip.hidden = true;
});

// ---- Reset conversation ----
resetBtn.addEventListener("click", async () => {
  try {
    await fetch(`/api/chat/session/${sessionId}`, { method: "DELETE" });
  } catch {
    // kalau gagal pun tidak fatal — kita tetap mulai sessionId baru di sisi client
  }
  sessionId = crypto.randomUUID();
  chatLog.innerHTML = "";
  chatLog.appendChild(chatEmpty);
  chatEmpty.hidden = false;
  addSystemMessage("Percakapan baru dimulai. NutriChat tidak akan ingat obrolan sebelumnya.");
});

// ---- Submit handler ----
composerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = promptInput.value.trim();

  if (!text && !pendingFile) return; // tidak ada apa-apa untuk dikirim

  const kind = pendingFile ? pendingFile.kind : "text";
  const endpoint = ENDPOINTS[kind];

  addUserMessage(text, pendingFile);
  promptInput.value = "";
  promptInput.style.height = "auto";
  const sentFile = pendingFile;
  pendingFile = null;
  attachmentChip.hidden = true;
  Object.values(fileInputs).forEach((i) => (i.value = ""));

  const typingEl = addTypingIndicator();
  setBusy(true);

  try {
    const res = await sendToBackend(endpoint, { text, file: sentFile });
    typingEl.remove();

    if (!res.ok) {
      addSystemMessage(res.error || "Terjadi kesalahan saat menghubungi server.");
    } else {
      addBotMessage(res.data.reply);
    }
  } catch (err) {
    typingEl.remove();
    addSystemMessage(
      "Tidak bisa terhubung ke server. Pastikan backend (npm start) sedang berjalan."
    );
  } finally {
    setBusy(false);
  }
});

async function sendToBackend(endpoint, { text, file }) {
  let body;
  let headers = {};

  if (file) {
    const formData = new FormData();
    if (text) formData.append("prompt", text);
    formData.append("sessionId", sessionId);
    formData.append("file", file.file);
    body = formData; // fetch akan set Content-Type multipart otomatis
  } else {
    headers = { "Content-Type": "application/json" };
    body = JSON.stringify({ prompt: text, sessionId });
  }

  const res = await fetch(endpoint, { method: "POST", headers, body });
  const json = await res.json().catch(() => null);

  if (!res.ok || !json || json.success === false) {
    return { ok: false, error: json?.error || `Server membalas status ${res.status}` };
  }
  return { ok: true, data: json.data };
}

// ---- Render helpers ----
function hideEmptyState() {
  if (!chatEmpty.hidden) chatEmpty.hidden = true;
}

function scrollToBottom() {
  chatLog.scrollTop = chatLog.scrollHeight;
}

function addUserMessage(text, attachedFile) {
  hideEmptyState();
  const wrap = document.createElement("div");
  wrap.className = "msg msg--user";

  const fileTag = attachedFile
    ? `<span class="msg-file-tag">${KIND_ICON[attachedFile.kind]} ${escapeHtml(attachedFile.file.name)}</span><br/>`
    : "";

  wrap.innerHTML = `
    <span class="msg-avatar">🙋</span>
    <div class="msg-bubble">${fileTag}${escapeHtml(text)}</div>
  `;
  chatLog.appendChild(wrap);
  scrollToBottom();
}

function addBotMessage(text) {
  hideEmptyState();
  const wrap = document.createElement("div");
  wrap.className = "msg msg--bot";
  wrap.innerHTML = `
    <span class="msg-avatar">🌿</span>
    <div class="msg-bubble">${escapeHtml(text)}</div>
  `;
  chatLog.appendChild(wrap);
  scrollToBottom();
}

function addSystemMessage(text) {
  hideEmptyState();
  const wrap = document.createElement("div");
  wrap.className = "msg msg--system";
  wrap.innerHTML = `<div class="msg-bubble">${escapeHtml(text)}</div>`;
  chatLog.appendChild(wrap);
  scrollToBottom();
  return wrap;
}

function addTypingIndicator() {
  hideEmptyState();
  const wrap = document.createElement("div");
  wrap.className = "msg msg--bot";
  wrap.innerHTML = `
    <span class="msg-avatar">🌿</span>
    <div class="msg-bubble">
      <span class="typing-dots"><span></span><span></span><span></span></span>
    </div>
  `;
  chatLog.appendChild(wrap);
  scrollToBottom();
  return wrap;
}

function setBusy(isBusy) {
  sendBtn.disabled = isBusy;
  promptInput.disabled = isBusy;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}
