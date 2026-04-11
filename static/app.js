// ============================================================
//  FocusFlow — Frontend Logic
//  Handles API calls, rendering, modals, and notifications.
// ============================================================

const API_BASE = window.location.origin;

// ── State ──────────────────────────────────────────────
let allTasks = [];
let currentFilter = "today";
let notifTimers = new Map(); // taskId -> {awal: timeoutId, galak: timeoutId}
let currentUser = localStorage.getItem("focusflow_username") || "";

// ── Smart Notification Builders ─────────────────────────
// Detects context from title/description to generate relevant, personal reminders.

const CONTEXT_KEYWORDS = {
  code:    ["koding", "coding", "code", "python", "javascript", "typescript", "react", "vue", "laravel", "api", "backend", "frontend", "debug", "develop", "programming", "html", "css", "sql", "database", "git", "deploy"],
  work:    ["meeting", "rapat", "presentasi", "proposal", "laporan", "report", "email", "project", "proyek", "deadline", "client", "klien", "kantor", "office", "kerja", "kerjaan", "perusahaan", "bisnis"],
  study:   ["belajar", "study", "review", "materi", "kuliah", "lecture", "ujian", "exam", "tes", "quiz", "revisi", "bab", "chapter", "skripsi", "thesis", "tugas", "assignment"],
  fitness: ["gym", "olahraga", "exercise", "workout", "lari", "run", "renang", "yoga", "push up", "sit up", "fitnes"],
  read:    ["baca", "read", "membaca", "artikel", "article", "jurnal", "journal", "buku", "book", "novel", "majalah"],
  design:  ["desain", "design", "figma", "ui", "ux", "mockup", "prototype", "logo", "banner", "ilustrasi", "illustration"],
};

const NOTIF_AWAL_TEMPLATES = {
  code:    (name, title) => `⏰ Hey ${name}, waktunya fokus ngoding! Sesi "${title}" udah nunggu kamu. Siapkan editor-mu! 💻`,
  work:    (name, title) => `⏰ ${name}, waktunya mulai "${title}". Profesional selalu siap tepat waktu! 💼`,
  study:   (name, title) => `⏰ Hei ${name}! Sudah waktunya sesi belajar "${title}". Ayo, investasi terbaik ada di otakmu! 📚`,
  fitness: (name, title) => `⏰ Ayo ${name}, waktu sesi "${title}" udah tiba! Badan sehat = produktivitas max. 💪`,
  read:    (name, title) => `⏰ ${name}, saatnya membaca "${title}". Satu bab sehari bikin kamu lebih cerdas dari kemarin! 📖`,
  design:  (name, title) => `⏰ ${name}, waktu berkreasi! Sesi "${title}" menunggumu. Keluarkan ide terbaikmu! 🎨`,
  default: (name, title) => `⏰ Halo ${name}! Waktunya mengerjakan "${title}". Yuk mulai, sedikit-sedikit jadi bukit! 🚀`,
};

const NOTIF_GALAK_TEMPLATES = {
  code:    (name, title) => `🔥 ${name}! "${title}" belum kelar juga?! Bug itu nggak akan fix sendiri. Balik ke editor SEKARANG!`,
  work:    (name, title) => `🔥 ${name}! "${title}" masih nggak beres?! Klien/atasan kamu nungguin tuh. Kerjain sekarang!`,
  study:   (name, title) => `🔥 ${name}! "${title}" masih numpuk?! Waktu terus berjalan, kamu masih scrolling ya? FOKUS!`,
  fitness: (name, title) => `🔥 ${name}! Nge-skip "${title}" lagi?! Otot nggak akan tumbuh dari kasur. Gerak sekarang!`,
  read:    (name, title) => `🔥 ${name}! "${title}" masih halaman 0?! Orang sukses baca 30 menit sehari. Kamu mau kalah?`,
  design:  (name, title) => `🔥 ${name}! "${title}" masih kosong?! Deadline desain nggak peduli kamu lagi rebahan. Ayo mulai!`,
  default: (name, title) => `🔥 WOI ${name}! "${title}" masih belum dikerjain! Jangan tunda-tunda lagi, mulai sekarang!`,
};

function detectContext(title, description) {
  const text = `${title} ${description || ""}`.toLowerCase();
  for (const [ctx, keywords] of Object.entries(CONTEXT_KEYWORDS)) {
    if (keywords.some(kw => text.includes(kw))) return ctx;
  }
  return "default";
}

function buildNotifAwal(username, title, description) {
  const ctx = detectContext(title, description);
  return NOTIF_AWAL_TEMPLATES[ctx](username, title);
}

function buildNotifGalak(username, title, description) {
  const ctx = detectContext(title, description);
  return NOTIF_GALAK_TEMPLATES[ctx](username, title);
}

// ── Focus Mode State ───────────────────────────────────
let focusState = {
  active: false,
  taskId: null,
  taskTitle: "",
  durationSec: 0,
  remainingSec: 0,
  intervalId: null,
  startedAt: null,
  escapeCount: 0,
  totalEscapes: parseInt(localStorage.getItem("focusflow_total_escapes") || "0"),
  leftAt: null, // timestamp when user left tab
};

const SHAME_MESSAGES = [
  "🔥 WOI! Baru berapa detik fokus udah kabur! Mau lulus kapan?!",
  "😤 Balik lagi? Sosmed-nya udah nggak lari kemana kok. FOKUS.",
  "💀 Kamu buka sosmed? IPK-mu nangis di pojokan tuh.",
  "🤡 Kabur lagi? Semester depan nambah 1 tahun ya santai aja.",
  "👻 Skripsimu menghantuimu karena kamu ghosting dia.",
  "📉 Escape lagi = 1 tahun tambah masa studi. Pilih yang bijak.",
  "🔥 Kosan makin sempit, tugas makin numpuk, kamu malah scroll.",
  "😱 Dosenmu lagi nulis revisi baru. Kamu malah buka TikTok?",
  "💸 Uang SPP ortu nggak gratis. Balik fokus SEKARANG.",
  "🫠 Kalau fokusnya kayak gini, wisuda 2030 ya?",
];

const FOCUS_QUOTES = [
  '"Skripsimu nggak akan nulis dirinya sendiri."',
  '"1 jam fokus > 5 jam sambil scroll sosmed."',
  '"Wisuda itu bukan mimpi kalau kamu eksekusi."',
  '"Kamu lebih kuat dari distraksi. Buktikan."',
  '"Deadline nggak peduli perasaanmu. Ayo kerja."',
  '"Tiap menit fokus = selangkah lebih dekat wisuda."',
  '"Orang sukses bukan yg paling pintar, tapi paling disiplin."',
];

// ── DOM Elements ───────────────────────────────────────
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const taskListEl = $("#task-list");
const emptyStateEl = $("#empty-state");
const progressBar = $("#progress-bar");
const statsBadge = $("#stats-badge");
const headerDate = $("#header-date");
const modalOverlay = $("#modal-overlay");
const fabBtn = $("#fab-add");
const btnNotifPermission = $("#btn-notif-permission");

// ── Init ─────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  renderDate();
  registerServiceWorker();
  setupEventListeners();
  setDefaultStartTime();
  setupFocusMode();
  setupLogin();
});

// ── Register Service Worker ────────────────────────────
async function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.register("/service-worker.js");
      console.log("[App] SW registered:", reg.scope);
    } catch (err) {
      console.warn("[App] SW registration failed:", err);
    }
  }
}

// ── Render Header Date & Greeting ─────────────────────
function renderDate() {
  const now = new Date();
  const options = { weekday: "long", year: "numeric", month: "long", day: "numeric" };
  const dateEl = $("#header-date");
  if (dateEl) dateEl.textContent = now.toLocaleDateString("id-ID", options);

  const greetEl = $("#header-greeting");
  const nameEl  = $("#header-name");
  if (currentUser && greetEl && nameEl) {
    const hour = now.getHours();
    let salam = "Good evening,";
    if (hour < 11) salam = "Good morning,";
    else if (hour < 15) salam = "Good afternoon,";
    else if (hour < 18) salam = "Good evening,";
    greetEl.textContent = `${salam} `;
    nameEl.textContent = currentUser + " 👋";
  }
}

// ── Set default start time to now + 1 hour ─────────────
function setDefaultStartTime() {
  const now = new Date();
  now.setHours(now.getHours() + 1, 0, 0, 0);
  const iso = now.toISOString().slice(0, 16);
  $("#input-start").value = iso;
}

// ══════════════════════════════════════════════════════
//  API CALLS
// ══════════════════════════════════════════════════════

async function loadTasks() {
  try {
    const res = await fetch(`${API_BASE}/api/tasks`);
    if (!res.ok) throw new Error("Failed to fetch tasks");
    allTasks = await res.json();
    renderTasks();
    scheduleAllNotifications();
  } catch (err) {
    console.error("[App] loadTasks:", err);
    showToast("❌ Failed to load tasks", "error");
  }
}

async function createTask(taskData) {
  try {
    // Add personalized, context-aware notifications based on the task
    if (currentUser && !taskData.notif_awal) {
      taskData.notif_awal = buildNotifAwal(currentUser, taskData.title, taskData.description);
    }
    if (currentUser && !taskData.notif_galak) {
      taskData.notif_galak = buildNotifGalak(currentUser, taskData.title, taskData.description);
    }
    const res = await fetch(`${API_BASE}/api/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(taskData),
    });
    if (!res.ok) throw new Error("Failed to create task");
    const task = await res.json();
    allTasks.push(task);
    renderTasks();
    scheduleNotification(task);
    showToast("✅ Task saved!", "success");
    return task;
  } catch (err) {
    console.error("[App] createTask:", err);
    showToast("❌ Failed to save task", "error");
  }
}

async function toggleTask(taskId) {
  try {
    const res = await fetch(`${API_BASE}/api/tasks/${taskId}/toggle`, { method: "PUT" });
    if (!res.ok) throw new Error("Failed to toggle task");
    const updated = await res.json();
    const idx = allTasks.findIndex((t) => t.id === taskId);
    if (idx !== -1) allTasks[idx] = updated;
    renderTasks();

    if (updated.is_completed) {
      clearTaskNotifs(taskId);
      showToast("🎉 Task completed! Mantap!", "success");
      // Trigger mood tracker
      setTimeout(() => openMoodTracker(updated.title), 600);
    } else {
      scheduleNotification(updated);
    }
  } catch (err) {
    console.error("[App] toggleTask:", err);
    showToast("❌ Toggle failed", "error");
  }
}

async function deleteTask(taskId) {
  try {
    const res = await fetch(`${API_BASE}/api/tasks/${taskId}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Failed to delete task");
    allTasks = allTasks.filter((t) => t.id !== taskId);
    clearTaskNotifs(taskId);
    renderTasks();
    showToast("🗑️ Task deleted", "info");
  } catch (err) {
    console.error("[App] deleteTask:", err);
    showToast("❌ Delete failed", "error");
  }
}

async function generateTimeline(prompt) {
  const btnText = $("#ai-btn-text");
  const btnLoading = $("#ai-btn-loading");
  const btn = $("#btn-generate-ai");

  btn.disabled = true;
  btnText.classList.add("hidden");
  btnLoading.classList.remove("hidden");

  try {
    const res = await fetch(`${API_BASE}/api/generate-timeline`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        username: currentUser,
        // Send user's local time so backend can schedule tasks to the correct timezone
        client_now: new Date().toISOString().slice(0, 16),  // "2026-04-08T10:54"
      }),
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail || "AI generation failed");
    }

    const data = await res.json();
    // Merge new tasks into state
    if (data.tasks) {
      allTasks.push(...data.tasks);
      data.tasks.forEach((t) => scheduleNotification(t));
    }
    renderTasks();
    closeModal();
    showToast(data.message || "✨ Timeline generated!", "success");
  } catch (err) {
    console.error("[App] generateTimeline:", err);
    showToast(`❌ ${err.message}`, "error");
  } finally {
    btn.disabled = false;
    btnText.classList.remove("hidden");
    btnLoading.classList.add("hidden");
  }
}

// ══════════════════════════════════════════════════════
//  RENDERING
// ══════════════════════════════════════════════════════

function renderTasks() {
  const filtered = filterTasks(allTasks, currentFilter);
  updateStats();

  // Apply search filter after tab filter
  const searchQuery = ($("#search-input")?.value || "").toLowerCase().trim();
  const searched = searchQuery
    ? filtered.filter(t => t.title.toLowerCase().includes(searchQuery) || (t.description || "").toLowerCase().includes(searchQuery))
    : filtered;

  if (searched.length === 0) {
    taskListEl.innerHTML = "";
    emptyStateEl.classList.remove("hidden");
    return;
  }

  emptyStateEl.classList.add("hidden");

  taskListEl.innerHTML = searched
    .map((task, i) => {
      const priorityClass = `task-card-${task.priority}`;
      const priorityEmoji = task.priority === 'high' ? '🔴' : task.priority === 'medium' ? '🔵' : '🟢';
      const priorityLabel = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
      return `
      <div class="task-card ${priorityClass} ${task.is_completed ? 'task-completed' : ''} animate-fade-in"
           style="animation-delay: ${i * 50}ms" data-task-id="${task.id}">
        <div class="task-card-inner">
          <div class="flex items-start gap-3">
            <!-- Checkbox -->
            <input type="checkbox" class="task-checkbox mt-0.5"
              ${task.is_completed ? 'checked' : ''}
              onchange="toggleTask(${task.id})" />

            <!-- Content -->
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2 mb-1">
                <h3 class="task-title-text text-sm font-bold truncate">${escapeHtml(task.title)}</h3>
                <span class="badge-${task.priority} text-[9px] font-black px-2 py-0.5 rounded-full uppercase flex-shrink-0 tracking-wide">
                  ${priorityEmoji} ${priorityLabel}
                </span>
              </div>
              ${task.description ? `<p class="text-xs text-slate-500 mb-2 line-clamp-2">${escapeHtml(task.description)}</p>` : ""}
              <div class="flex items-center gap-3 text-[11px] text-slate-400 font-medium">
                ${task.start_time ? `<span class="flex items-center gap-1">🕐 ${formatTime(task.start_time)}</span>` : ""}
                <span class="flex items-center gap-1">⏱️ ${task.duration_minutes}min</span>
              </div>
            </div>

            <!-- Actions -->
            <div class="flex flex-col gap-1 flex-shrink-0">
              ${!task.is_completed ? `
              <button onclick="startFocusMode(${task.id})"
                class="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-brand hover:bg-blue-50 transition-all"
                title="Focus Mode">🎯</button>` : ''}
              <button onclick="deleteTask(${task.id})"
                class="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-all"
                title="Delete">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          </div>

          <!-- Notification preview -->
          ${
            task.notif_awal || task.notif_galak ? `
            <div class="mt-3 pt-3 border-t border-slate-100 space-y-1.5">
              ${task.notif_awal ? `<p class="text-[10px] text-slate-400 flex items-start gap-1.5 italic"><span class="flex-shrink-0">🔔</span>${escapeHtml(task.notif_awal)}</p>` : ""}
              ${task.notif_galak ? `<p class="text-[10px] text-rose-400 flex items-start gap-1.5 italic"><span class="flex-shrink-0">🔥</span>${escapeHtml(task.notif_galak)}</p>` : ""}
            </div>` : ""
          }
        </div>
      </div>`;
    }).join("");
}

function filterTasks(tasks, filter) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);

  switch (filter) {
    case "today":
      return tasks.filter((t) => {
        if (!t.start_time) return false;
        const st = new Date(t.start_time);
        return st >= todayStart && st < todayEnd;
      });
    case "upcoming":
      return tasks.filter((t) => {
        if (!t.start_time) return false;
        return new Date(t.start_time) >= todayEnd;
      });
    case "all":
    default:
      return tasks;
  }
}

function updateStats() {
  const filtered = filterTasks(allTasks, currentFilter);
  const completed = filtered.filter(t => t.is_completed).length;
  const total = filtered.length;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  // Header stats
  if (statsBadge) statsBadge.textContent = `${completed}/${total} done`;
  if (progressBar) {
    progressBar.style.width = `${pct}%`;
    progressBar.style.background = pct === 100 && total > 0 ? '#ffffff' : 'rgba(255,255,255,0.9)';
  }

  // Total task count on hero
  const totalCountEl = $("#total-task-count");
  if (totalCountEl) totalCountEl.textContent = total;

  // Task count label
  const countLabel = $("#task-count-label");
  if (countLabel) countLabel.textContent = `${total} task${total !== 1 ? 's' : ''}`;

  // Stat pills (uses allTasks not filtered)
  const todoCount = allTasks.filter(t => !t.is_completed).length;
  const doneCount = allTasks.filter(t => t.is_completed).length;
  const activeCount = allTasks.filter(t => !t.is_completed && t.start_time && new Date(t.start_time) <= new Date()).length;

  const elTodo = $("#count-todo");
  const elActive = $("#count-inprogress");
  const elDone = $("#count-done");
  if (elTodo) elTodo.textContent = todoCount;
  if (elActive) elActive.textContent = activeCount;
  if (elDone) elDone.textContent = doneCount;
}

// ══════════════════════════════════════════════════════
//  NOTIFICATIONS (Local via Notification API)
// ══════════════════════════════════════════════════════

async function requestNotificationPermission() {
  if (!("Notification" in window)) {
    showToast("⚠️ Notifications not supported in this browser", "warning");
    return;
  }

  const permission = await Notification.requestPermission();
  if (permission === "granted") {
    showToast("🔔 Notifications enabled!", "success");
    btnNotifPermission.classList.add("text-academic-blue", "border-academic-blue/30");
  } else {
    showToast("🔕 Notifications blocked — enable in browser settings", "warning");
  }
}

function scheduleAllNotifications() {
  // Clear existing timers
  notifTimers.forEach((timers) => {
    if (timers.awal) clearTimeout(timers.awal);
    if (timers.galak) clearTimeout(timers.galak);
  });
  notifTimers.clear();

  allTasks.filter((t) => !t.is_completed && t.start_time).forEach(scheduleNotification);
}

function scheduleNotification(task) {
  if (!task.start_time || task.is_completed) return;
  if (Notification.permission !== "granted") return;

  const startTime = new Date(task.start_time).getTime();
  const now = Date.now();

  const timers = {};

  // notif_awal: at start_time
  const delayAwal = startTime - now;
  if (delayAwal > 0 && task.notif_awal) {
    timers.awal = setTimeout(() => {
      fireNotification("⏰ FocusFlow Reminder", task.notif_awal, task.id, "soft");
    }, delayAwal);
  }

  // notif_galak: 15 minutes after start_time IF task is still not completed
  const delayGalak = startTime + 15 * 60 * 1000 - now;
  if (delayGalak > 0 && task.notif_galak) {
    timers.galak = setTimeout(() => {
      // Re-check completion status
      const currentTask = allTasks.find((t) => t.id === task.id);
      if (currentTask && !currentTask.is_completed) {
        fireNotification("🔥 FocusFlow — WOI!", task.notif_galak, task.id, "harsh");
      }
    }, delayGalak);
  }

  notifTimers.set(task.id, timers);
}

function clearTaskNotifs(taskId) {
  const timers = notifTimers.get(taskId);
  if (timers) {
    if (timers.awal) clearTimeout(timers.awal);
    if (timers.galak) clearTimeout(timers.galak);
    notifTimers.delete(taskId);
  }
}

function fireNotification(title, body, tag, type = "soft") {
  if (Notification.permission !== "granted") return;

  // Play notification sound
  playNotifSound(type);

  // Try service worker notification first (works in background)
  if (navigator.serviceWorker && navigator.serviceWorker.controller) {
    navigator.serviceWorker.ready.then((reg) => {
      reg.showNotification(title, {
        body,
        icon: "/static/icon-512.png",
        badge: "/static/icon-512.png",
        tag: `focusflow-${tag}`,
        vibrate: [200, 100, 200, 100, 400],
        requireInteraction: true,
        silent: false,
      });
    });
  } else {
    // Fallback to regular Notification API
    new Notification(title, {
      body,
      icon: "/static/icon-512.png",
      tag: `focusflow-${tag}`,
    });
  }
}

// Generate notification sound using Web Audio API (works on mobile)
function playNotifSound(type = "soft") {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();

    if (type === "soft") {
      // Gentle soft chime (calm, pleasant)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      
      // Beautiful marimba-like double chime
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.1); // E5
      
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 1.2);

    } else {
      // Harsh aggressive beeps (urgent!)
      // First beep (high)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = "square"; // harsher waveform
      osc1.frequency.value = 830;
      gain1.gain.setValueAtTime(0.3, ctx.currentTime);
      gain1.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(ctx.currentTime);
      osc1.stop(ctx.currentTime + 0.2);

      // Second beep (higher)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = "square";
      osc2.frequency.value = 1050;
      gain2.gain.setValueAtTime(0.3, ctx.currentTime + 0.15);
      gain2.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(ctx.currentTime + 0.15);
      osc2.stop(ctx.currentTime + 0.35);

      // Third beep (highest — attention!)
      const osc3 = ctx.createOscillator();
      const gain3 = ctx.createGain();
      osc3.type = "square";
      osc3.frequency.value = 1320;
      gain3.gain.setValueAtTime(0.4, ctx.currentTime + 0.30);
      gain3.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);
      osc3.connect(gain3);
      gain3.connect(ctx.destination);
      osc3.start(ctx.currentTime + 0.30);
      osc3.stop(ctx.currentTime + 0.6);
    }

    // Cleanup
    setTimeout(() => ctx.close(), 1500);
  } catch (e) {
    console.warn("[App] Audio not available:", e);
  }
}

// ══════════════════════════════════════════════════════
//  MODAL
// ══════════════════════════════════════════════════════

function openModal() {
  modalOverlay.style.display = "flex";
  requestAnimationFrame(() => {
    modalOverlay.classList.remove("hidden");
  });
  document.body.style.overflow = "hidden";
}

function closeModal() {
  const sheet = $("#modal-sheet");
  sheet.style.animation = "none";
  sheet.offsetHeight; // Trigger reflow
  sheet.style.animation = "slide-down 0.3s ease reverse forwards";

  setTimeout(() => {
    modalOverlay.style.display = "none";
    modalOverlay.classList.add("hidden");
    sheet.style.animation = "";
    document.body.style.overflow = "";
  }, 280);
}

// ══════════════════════════════════════════════════════
//  EVENT LISTENERS
// ══════════════════════════════════════════════════════

function setupEventListeners() {
  // FAB → open modal
  fabBtn.addEventListener("click", openModal);

  // Backdrop click → close modal
  modalOverlay.addEventListener("click", (e) => {
    if (e.target === modalOverlay) closeModal();
  });

  // Notification permission
  btnNotifPermission.addEventListener("click", requestNotificationPermission);

  // Tab switching (Manual / AI)
  $$(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const tab = btn.dataset.tab;
      $("#tab-manual").classList.toggle("hidden", tab !== "manual");
      $("#tab-ai").classList.toggle("hidden", tab !== "ai");
    });
  });

  // Filter tabs (Today / Upcoming / All) — pure CSS class via .active
  $$("fieldset .tab-filter, .tab-filter-pill .tab-filter, .tab-filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$("fieldset .tab-filter, .tab-filter-pill .tab-filter, .tab-filter").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentFilter = btn.dataset.filter;
      renderTasks();
    });
  });

  // Save manual task
  $("#btn-save-manual").addEventListener("click", () => {
    const title = $("#input-title").value.trim();
    if (!title) {
      showToast("⚠️ Title is required!", "warning");
      return;
    }

    createTask({
      title,
      description: $("#input-desc").value.trim(),
      duration_minutes: parseInt($("#input-duration").value) || 60,
      priority: $("#input-priority").value,
      start_time: $("#input-start").value || null,
    });

    // Reset form
    $("#input-title").value = "";
    $("#input-desc").value = "";
    $("#input-duration").value = "60";
    $("#input-priority").value = "medium";
    setDefaultStartTime();
    closeModal();
  });

  // Generate AI timeline
  $("#btn-generate-ai").addEventListener("click", () => {
    const prompt = $("#input-ai-prompt").value.trim();
    if (!prompt) {
      showToast("⚠️ Please describe your goals first!", "warning");
      return;
    }
    generateTimeline(prompt);
  });

  // Search input → live filter
  const searchInput = $("#search-input");
  if (searchInput) {
    searchInput.addEventListener("input", () => renderTasks());
  }

  // Modal close button (✕)
  const btnClose = $("#btn-modal-close");
  if (btnClose) btnClose.addEventListener("click", closeModal);

  // Keyboard: Escape to close modal
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });
}

// ══════════════════════════════════════════════════════
//  TOAST NOTIFICATIONS
// ══════════════════════════════════════════════════════

function showToast(message, type = "info") {
  const container = $("#toast-container");
  const colors = {
    success: "border-emerald-200 bg-emerald-50 text-emerald-800 shadow-sm",
    error: "border-rose-200 bg-rose-50 text-rose-800 shadow-sm",
    warning: "border-amber-200 bg-amber-50 text-amber-800 shadow-sm",
    info: "border-blue-200 bg-blue-50 text-blue-800 shadow-sm",
  };

  const toast = document.createElement("div");
  toast.className = `toast pointer-events-auto px-5 py-3 rounded-lg border ${colors[type] || colors.info} text-sm font-semibold transition-all backdrop-blur-[2px] bg-white/90`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.transition = "all 0.3s ease";
    toast.style.opacity = "0";
    toast.style.transform = "translateY(-10px)";
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ══════════════════════════════════════════════════════
//  UTILITIES
// ══════════════════════════════════════════════════════

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function formatTime(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  const today = new Date();
  const isToday =
    d.getDate() === today.getDate() &&
    d.getMonth() === today.getMonth() &&
    d.getFullYear() === today.getFullYear();

  const time = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });

  if (isToday) return time;

  const date = d.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
  return `${date}, ${time}`;
}

// ══════════════════════════════════════════════════════
//  FOCUS MODE
// ══════════════════════════════════════════════════════

function setupFocusMode() {
  // Quit button
  $("#btn-focus-quit").addEventListener("click", stopFocusMode);

  // Page Visibility API — detect tab switch / minimize
  document.addEventListener("visibilitychange", handleVisibilityChange);

  // Keyboard: Escape to quit focus
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && focusState.active) {
      stopFocusMode();
    }
  });
}

function startFocusMode(taskId) {
  const task = allTasks.find((t) => t.id === taskId);
  if (!task) return;

  // Set focus state
  focusState.active = true;
  focusState.taskId = taskId;
  focusState.taskTitle = task.title;
  focusState.durationSec = task.duration_minutes * 60;
  focusState.remainingSec = task.duration_minutes * 60;
  focusState.escapeCount = 0;
  focusState.startedAt = Date.now();
  focusState.leftAt = null;

  // Update UI
  $("#focus-task-title").textContent = task.title;
  $("#focus-escape-count").textContent = "0";
  $("#focus-elapsed").textContent = "0m";
  $("#focus-shame-msg").classList.add("hidden");
  $("#focus-quote").textContent = FOCUS_QUOTES[Math.floor(Math.random() * FOCUS_QUOTES.length)];

  // Show overlay
  const overlay = $("#focus-overlay");
  overlay.style.display = "flex";
  overlay.classList.remove("hidden");
  document.body.style.overflow = "hidden";

  // Hide FAB
  fabBtn.style.display = "none";

  // Start countdown
  updateFocusTimerDisplay();
  focusState.intervalId = setInterval(focusTick, 1000);

  showToast("🎯 Focus Mode activated! Stay strong!", "success");
}

function stopFocusMode() {
  if (!focusState.active) return;

  focusState.active = false;
  clearInterval(focusState.intervalId);
  focusState.intervalId = null;

  // Hide overlay
  const overlay = $("#focus-overlay");
  overlay.style.display = "none";
  overlay.classList.add("hidden");
  document.body.style.overflow = "";

  // Show FAB
  fabBtn.style.display = "flex";

  // Calculate elapsed
  const elapsedSec = focusState.durationSec - focusState.remainingSec;
  const elapsedMin = Math.floor(elapsedSec / 60);

  if (focusState.remainingSec <= 0) {
    // Timer completed!
    showToast(`🏆 Focus selesai! ${focusState.taskTitle} — ${elapsedMin}m fokus! MANTAP!`, "success");
    // Auto-complete the task (mood tracker will trigger from toggleTask)
    toggleTask(focusState.taskId);
  } else {
    showToast(`⏸️ Focus stopped after ${elapsedMin}m. Kabur ${focusState.escapeCount}x.`, "warning");
  }

  // Save total escapes to localStorage
  focusState.totalEscapes += focusState.escapeCount;
  localStorage.setItem("focusflow_total_escapes", focusState.totalEscapes.toString());
}

function focusTick() {
  if (!focusState.active) return;

  focusState.remainingSec--;

  if (focusState.remainingSec <= 0) {
    focusState.remainingSec = 0;
    updateFocusTimerDisplay();
    stopFocusMode();
    return;
  }

  updateFocusTimerDisplay();

  // Update elapsed time display
  const elapsedSec = focusState.durationSec - focusState.remainingSec;
  const elapsedMin = Math.floor(elapsedSec / 60);
  $("#focus-elapsed").textContent = elapsedMin < 60 ? `${elapsedMin}m` : `${Math.floor(elapsedMin / 60)}h ${elapsedMin % 60}m`;
}

function updateFocusTimerDisplay() {
  const mins = Math.floor(focusState.remainingSec / 60);
  const secs = focusState.remainingSec % 60;
  $("#focus-timer-display").textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  // Update progress bar
  const pct = (focusState.remainingSec / focusState.durationSec) * 100;
  $("#focus-progress-fill").style.width = `${pct}%`;
}

function handleVisibilityChange() {
  if (!focusState.active) return;

  if (document.hidden) {
    // User LEFT the tab
    focusState.leftAt = Date.now();
    focusState.escapeCount++;
    focusState.totalEscapes++;

    // Fire savage notification
    const msg = SHAME_MESSAGES[Math.floor(Math.random() * SHAME_MESSAGES.length)];
    fireNotification("🚨 KABUR DARI TUGAS!", msg, "focus-escape", "harsh");

  } else {
    // User CAME BACK
    const awayDuration = focusState.leftAt ? Math.floor((Date.now() - focusState.leftAt) / 1000) : 0;

    // Update escape counter display
    const countEl = $("#focus-escape-count");
    countEl.textContent = focusState.escapeCount;

    // Shake animation
    const section = $("#focus-escape-section");
    section.classList.add("focus-escape-shake");
    setTimeout(() => section.classList.remove("focus-escape-shake"), 500);

    // Show shame message
    const shameMsg = $("#focus-shame-msg");
    const shameText = $("#focus-shame-text");

    let message;
    if (awayDuration > 60) {
      message = `🤡 Kabur ${awayDuration} detik?! Segitu lamanya bisa nulis 1 paragraf skripsi! Ini kabur ke-${focusState.escapeCount} kamu.`;
    } else if (awayDuration > 30) {
      message = SHAME_MESSAGES[Math.floor(Math.random() * SHAME_MESSAGES.length)] + ` (Kabur ke-${focusState.escapeCount})`;
    } else {
      message = `👀 Cuma ${awayDuration} detik sih... tapi tetep keitung ya! Escape ke-${focusState.escapeCount}.`;
    }

    shameText.textContent = message;
    shameMsg.classList.remove("hidden");

    // Auto-hide shame message after 5 seconds
    setTimeout(() => {
      shameMsg.classList.add("hidden");
    }, 5000);

    // Update quote randomly
    $("#focus-quote").textContent = FOCUS_QUOTES[Math.floor(Math.random() * FOCUS_QUOTES.length)];

    // Save escapes
    localStorage.setItem("focusflow_total_escapes", focusState.totalEscapes.toString());

    showToast(`😤 Balik juga! Itu kabur ke-${focusState.escapeCount}. FOKUS!`, "warning");
  }
}

// ══════════════════════════════════════════════════════
//  MOOD TRACKER
// ══════════════════════════════════════════════════════

const MOOD_RESPONSES = {
  semangat: [
    {
      emoji: "🔥",
      text: "MANTAP! Energi kamu luar biasa! Lanjutkan momentum ini — capai task berikutnya sebelum semangat ini luntur!",
      linkText: "🎵 Playlist Semangat Belajar",
      linkUrl: "https://www.youtube.com/watch?v=jfKfPfyJRdk",
      linkStyle: "background: linear-gradient(135deg, #FF0000, #ff4444); color: #fff;",
    },
    {
      emoji: "💪",
      text: "Kamu keren banget! Giliran task berikutnya. Ingat: konsistensi > motivasi. Keep going!",
      linkText: "🎧 Lofi Hip Hop Radio",
      linkUrl: "https://www.youtube.com/watch?v=jfKfPfyJRdk",
      linkStyle: "background: linear-gradient(135deg, #FF0000, #ff4444); color: #fff;",
    },
  ],
  biasa: [
    {
      emoji: "👍",
      text: "Nggak apa-apa biasa aja. Yang penting SELESAI. Setidaknya kamu nggak procrastinate — itu udah W besar.",
      linkText: "🎵 Chill Study Beats",
      linkUrl: "https://www.youtube.com/watch?v=lTRiuFIWV54",
      linkStyle: "background: linear-gradient(135deg, #1DB954, #1ed760); color: #000;",
    },
    {
      emoji: "☕",
      text: "Hm, biasa aja ya? Ambil kopi dulu gih, terus lanjut task berikutnya. Small progress is still progress!",
      linkText: "☕ Coffee Shop Ambience",
      linkUrl: "https://www.youtube.com/watch?v=h2zkV-l_TbY",
      linkStyle: "background: linear-gradient(135deg, #8B4513, #D2691E); color: #fff;",
    },
  ],
  capek: [
    {
      emoji: "🫂",
      text: "Oke, kamu udah worth it banget hari ini. Istirahat 15 menit dulu, nggak ada yang akan marah. Dengerin ini biar rileks:",
      linkText: "🎵 Lofi Relax & Chill",
      linkUrl: "https://www.youtube.com/watch?v=lTRiuFIWV54",
      linkStyle: "background: linear-gradient(135deg, #1DB954, #1ed760); color: #000;",
    },
    {
      emoji: "😴",
      text: "Capek itu tanda kamu udah kerja keras. Power nap 20 menit or dengerin musik lo-fi sambil merem-merem bentar:",
      linkText: "🌙 Sleep/Relax Lofi",
      linkUrl: "https://www.youtube.com/watch?v=rUxyKA_-grg",
      linkStyle: "background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #fff;",
    },
    {
      emoji: "🍃",
      text: "Hey, istirahat itu bagian dari produktivitas. Coba stretching 5 menit, tarik napas, atau dengerin ini:",
      linkText: "🧘 Ambient Nature Sounds",
      linkUrl: "https://www.youtube.com/watch?v=lE6RYpe9IT0",
      linkStyle: "background: linear-gradient(135deg, #059669, #34d399); color: #000;",
    },
  ],
  stres: [
    {
      emoji: "🧠",
      text: "Stres itu wajar. Tapi inget, kamu nggak sendirian. Coba technique 5-4-3-2-1 grounding, atau dengerin ini sampai tenang:",
      linkText: "🎵 Calming Piano Music",
      linkUrl: "https://www.youtube.com/watch?v=77ZozI0rw7w",
      linkStyle: "background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #fff;",
    },
    {
      emoji: "💭",
      text: "Skripsi/tugas memang bikin stres, tapi kamu udah buktiin bisa selesaiin task ini. Take a step back, breathe, dan dengerin ini:",
      linkText: "🌊 Ocean Waves + Study",
      linkUrl: "https://www.youtube.com/watch?v=bn9F19Hi1Lk",
      linkStyle: "background: linear-gradient(135deg, #0ea5e9, #38bdf8); color: #000;",
    },
    {
      emoji: "🫠",
      text: "Kamu butuh reset. Jauh dari layar sebentar, jalan keluar 10 menit, atau coba ini dulu biar otak adem:",
      linkText: "🧊 Stress Relief Playlist",
      linkUrl: "https://open.spotify.com/playlist/37i9dQZF1DWXe9gFZP0gtP",
      linkStyle: "background: linear-gradient(135deg, #1DB954, #1ed760); color: #000;",
    },
  ],
};

let moodTaskName = "";

function openMoodTracker(taskTitle) {
  moodTaskName = taskTitle;
  $("#mood-task-name").textContent = taskTitle;
  $("#mood-response").classList.add("hidden");

  // Reset mood button selection
  document.querySelectorAll(".mood-btn").forEach((btn) => {
    btn.classList.remove("selected");
  });

  // Show overlay
  const overlay = $("#mood-overlay");
  overlay.style.display = "flex";
  overlay.classList.remove("hidden");
}

function selectMood(mood) {
  // Highlight selected button
  document.querySelectorAll(".mood-btn").forEach((btn) => {
    btn.classList.remove("selected");
    if (btn.dataset.mood === mood) btn.classList.add("selected");
  });

  // Pick random response for this mood
  const responses = MOOD_RESPONSES[mood];
  const response = responses[Math.floor(Math.random() * responses.length)];

  // Update response UI
  $("#mood-response-emoji").textContent = response.emoji;
  $("#mood-response-text").textContent = response.text;
  $("#mood-response-link").href = response.linkUrl;
  $("#mood-response-link").style.cssText = response.linkStyle;
  $("#mood-link-text").textContent = response.linkText;

  // Show response with animation
  const responseEl = $("#mood-response");
  responseEl.classList.remove("hidden");
  responseEl.style.animation = "none";
  responseEl.offsetHeight; // reflow
  responseEl.style.animation = "fade-in 0.4s ease-out";

  // Update close button text based on mood
  const closeBtn = $("#btn-mood-close");
  if (mood === "capek" || mood === "stres") {
    closeBtn.textContent = "Istirahat dulu ya 🌙";
  } else {
    closeBtn.textContent = "Lanjut Kerja! 💪";
  }

  // Save mood to localStorage for history
  saveMoodHistory(mood);
}

function closeMoodTracker() {
  const overlay = $("#mood-overlay");
  overlay.style.display = "none";
  overlay.classList.add("hidden");
}

function saveMoodHistory(mood) {
  const history = JSON.parse(localStorage.getItem("focusflow_mood_history") || "[]");
  history.push({
    mood,
    task: moodTaskName,
    timestamp: new Date().toISOString(),
  });
  // Keep last 50 entries
  if (history.length > 50) history.shift();
  localStorage.setItem("focusflow_mood_history", JSON.stringify(history));
}

// ══════════════════════════════════════════════════════
//  LOGIN SYSTEM
// ══════════════════════════════════════════════════════

function setupLogin() {
  const loginOverlay = $("#login-overlay");
  const loginInput = $("#login-name");
  const loginBtn = $("#btn-login");

  // If already logged in, skip login screen
  if (currentUser) {
    loginOverlay.style.display = "none";
    renderDate(); // Re-render with greeting
    loadTasks();
    autoRequestNotifPermission();
    return;
  }

  // Enable/disable button based on input
  loginInput.addEventListener("input", () => {
    const val = loginInput.value.trim();
    loginBtn.disabled = val.length < 2;
  });

  // Handle login
  loginBtn.addEventListener("click", () => handleLogin());
  loginInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && loginInput.value.trim().length >= 2) {
      handleLogin();
    }
  });

  // Focus the input
  setTimeout(() => loginInput.focus(), 500);
}

function handleLogin() {
  const loginInput = $("#login-name");
  const name = loginInput.value.trim();
  if (name.length < 2) return;

  // Save username
  currentUser = name;
  localStorage.setItem("focusflow_username", name);

  // Hide login screen with fade
  const loginOverlay = $("#login-overlay");
  loginOverlay.style.transition = "opacity 0.5s ease, transform 0.5s ease";
  loginOverlay.style.opacity = "0";
  loginOverlay.style.transform = "scale(1.05)";

  setTimeout(() => {
    loginOverlay.style.display = "none";

    // Update greeting
    renderDate();

    // Load tasks
    loadTasks();

    // Auto-request notification permission
    autoRequestNotifPermission();

    showToast(`👋 Selamat datang, ${name}! Siap produktif hari ini?`, "success");
  }, 500);
}

async function autoRequestNotifPermission() {
  if (!("Notification" in window)) return;

  if (Notification.permission === "default") {
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      showToast("🔔 Notifikasi aktif! Kamu bakal diingetin sama FocusFlow!", "success");
      btnNotifPermission.classList.add("text-academic-blue", "border-academic-blue/30");
    }
  } else if (Notification.permission === "granted") {
    btnNotifPermission.classList.add("text-academic-blue", "border-academic-blue/30");
  }
}
