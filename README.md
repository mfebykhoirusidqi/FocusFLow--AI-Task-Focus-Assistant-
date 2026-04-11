<div align="center">

# ⚡ FocusFlow — AI-Powered Task & Focus Assistant

<p align="center">
  <img src="https://img.shields.io/badge/AI%20Powered-Gemini%202.5%20Flash-4285F4?style=for-the-badge&logo=google&logoColor=white" />
  <img src="https://img.shields.io/badge/Backend-FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" />
  <img src="https://img.shields.io/badge/Database-SQLAlchemy%20%2B%20SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" />
  <img src="https://img.shields.io/badge/PWA-Installable-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" />
</p>

<p align="center">
  <strong>A production-ready Progressive Web App that turns natural language goals into AI-generated, personalized task timelines — powered by Google Gemini 2.5 Flash.</strong>
</p>

<p align="center">
  <a href="#-demo">Demo</a> •
  <a href="#-key-features">Features</a> •
  <a href="#-ai-architecture">AI Architecture</a> •
  <a href="#-tech-stack">Tech Stack</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-api-reference">API Reference</a>
</p>

---

</div>

## 🎯 Project Overview

**FocusFlow** is an intelligent productivity PWA that integrates **Google Gemini 2.5 Flash** to transform a user's high-level goals into structured, time-aware task schedules — complete with contextual AI-generated notifications tailored to the user's specific work domain (coding, design, studying, fitness, etc.).

This project demonstrates end-to-end **AI product engineering**: from prompt design and LLM integration, to RESTful API design, real-time browser notifications, offline-first PWA architecture, and a polished mobile-first UI.

> 💡 **Built as a portfolio project showcasing production-grade AI integration skills for AI Engineer roles.**

---

## ✨ Key Features

### 🤖 Generative AI — Smart Task Planning
- **Natural Language to Structured Schedule**: Users describe their goal in plain text; Gemini 2.5 Flash decomposes it into time-blocked sub-tasks with duration, priority, and start times.
- **Context-Aware Prompt Engineering**: The system prompt dynamically injects the user's **real-time local timezone**, username, and task context to produce highly personalized and realistic schedules.
- **JSON Schema Enforcement**: A strict output format is enforced via the system prompt, with server-side parsing, validation, and graceful error handling for malformed LLM responses.

### 📅 Smart Notification Engine
- **Dual-mode notifications**: Gentle warm reminders (`notif_awal`) at task start, and escalating "savage" sarcastic alerts (`notif_galak`) 15 minutes after if the task remains incomplete.
- **Context Detection (NLP)**: A custom keyword-matching engine detects task domain (coding, meeting, fitness, reading, design) from title and description, selecting the most relevant notification template automatically — without calling an LLM for each notification.
- **Web Push via Service Worker**: Notifications are delivered through the browser's Push API, working even when the tab is in the background.

### 🎯 Focus Mode (Deep Work Session)
- **Pomodoro-style timer** with live countdown and progress ring.
- **Tab-leave detection** using the Page Visibility API — logs "escape events" and fires shame notifications to bring the user back.
- **Focus integrity tracking** with localStorage-persisted escape history.

### 📊 Mood Tracker & Wellbeing
- Post-task completion mood check-in with four states: Energized / Okay / Tired / Stressed.
- **Adaptive AI responses** with curated YouTube/Spotify resource links tailored to how the user feels after finishing work.

### 📱 Progressive Web App (PWA)
- **Fully installable** on Android, iOS, and desktop via `manifest.json`.
- **Offline-first** via Service Worker with network-first caching strategy.
- **Background notification delivery** even when the browser is closed.

---

## 🏗️ AI Architecture

```
┌─────────────────────────────────────────────────────────┐
│                      FRONTEND (PWA)                      │
│  ┌──────────────┐    ┌──────────────┐   ┌────────────┐  │
│  │  Manual Task  │    │  AI Prompt   │   │ Focus Mode │  │
│  │    Editor    │    │    Input     │   │   Timer    │  │
│  └──────┬───────┘    └──────┬───────┘   └─────┬──────┘  │
│         │                  │                  │          │
│         └──────────────────┴──────────────────┘          │
│                            │ REST API                     │
└────────────────────────────┼────────────────────────────-┘
                             │
┌────────────────────────────▼─────────────────────────────┐
│                    FASTAPI BACKEND                        │
│  ┌──────────────────────────────────────────────────┐    │
│  │            POST /api/generate-timeline            │    │
│  │                                                   │    │
│  │  1. Parse user prompt + local datetime            │    │
│  │  2. Inject context into SYSTEM_PROMPT_TEMPLATE    │    │
│  │  3. Multi-turn conversation → Gemini 2.5 Flash    │    │
│  │  4. Extract & validate JSON schema from response  │    │
│  │  5. Compute absolute datetime from day_offset     │    │
│  │  6. Persist tasks to SQLite via SQLAlchemy ORM    │    │
│  │  7. Return saved tasks to client                  │    │
│  └────────────────────────┬─────────────────────────┘    │
│                           │                               │
│  ┌────────────────────────▼─────────────────────────┐    │
│  │            SQLAlchemy ORM + SQLite               │    │
│  │   Tasks: id, title, description, priority,       │    │
│  │          start_time, duration, notif_awal,       │    │
│  │          notif_galak, is_completed, created_at   │    │
│  └───────────────────────────────────────────────────┘   │
└───────────────────────────────────────────────────────────┘
```

### Prompt Engineering Design

The AI uses a **multi-turn conversation pattern** with Gemini:

```
[System Prompt]  ← Role + JSON schema + domain examples
[User Turn 1]    ← Confirms understanding
[Model Turn 1]   ← "Understood, I will schedule tasks..."
[User Turn 2]    ← Actual user goal prompt + injected real-time context
[Model Response] ← Structured JSON with tasks array
```

This multi-shot setup significantly reduces hallucination and improves JSON compliance from Gemini's responses. The system prompt template includes **5 domain-specific notification examples** so the model understands what contextually relevant (not generic) output looks like.

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| **AI / LLM** | Google Gemini 2.5 Flash (`google-genai >= 1.0.0`) | Task generation, context-aware prompting |
| **Backend** | FastAPI 0.115 + Uvicorn | Async REST API, static file serving |
| **ORM / DB** | SQLAlchemy 2.0 + SQLite | Task persistence, session management |
| **Frontend** | Vanilla JS + Tailwind CSS CDN | Zero-build-step SPA |
| **PWA** | Service Worker + Web App Manifest | Offline support, installability |
| **Notifications** | Web Push API + Notification API | Background push alerts |
| **Audio** | Web Audio API | Programmatic notification sounds |
| **Config** | python-dotenv | Secure API key management |

---

## 📁 Project Structure

```
focusflow/
├── main.py                  # FastAPI app — all routes, ORM, AI endpoint
├── requirements.txt         # Python dependencies
├── .env.example             # ✅ Safe template — copy to .env and add your key
├── .env                     # ⛔ Gitignored — your actual API key goes here
├── .gitignore               # Excludes .env, venv, __pycache__, *.db, etc.
├── focusflow.db             # SQLite database (auto-created on first run)
└── static/
    ├── index.html           # Full SPA — UI, Tailwind config, CSS vars
    ├── app.js               # Frontend logic — API calls, notifications, focus mode
    ├── manifest.json        # PWA manifest
    ├── service-worker.js    # Offline caching + push notification handler
    └── icon-512.png         # App icon
```

---

## 🚀 Quick Start

### Prerequisites
- Python 3.10+
- A [Google AI Studio](https://aistudio.google.com/) API key (free tier available)

### 1. Clone & Install

```bash
git clone https://github.com/mfebykhoirusidqi/FocusFLow--AI-Task-Focus-Assistant-.git
cd FocusFLow--AI-Task-Focus-Assistant-

# Create virtual environment
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

### 2. Configure API Key

```bash
# Copy the example env file
cp .env.example .env

# Then edit .env and add your key:
# GEMINI_API_KEY=your_actual_key_here
```

> 🔑 Get a **free** API key at [Google AI Studio](https://aistudio.google.com/) — no credit card required.  
> ⚠️ The `.env` file is listed in `.gitignore` and will **never** be committed to the repository.

### 3. Run

```bash
uvicorn main:app --reload --port 8000
```

Then open **http://localhost:8000** in your browser. The app is installable as a PWA directly from the browser.

---

## 📡 API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/` | Serve main PWA page |
| `GET` | `/api/tasks` | Retrieve all tasks (ordered by start time) |
| `GET` | `/api/tasks/today` | Retrieve today's tasks |
| `POST` | `/api/tasks` | Create a task manually |
| `PUT` | `/api/tasks/{id}` | Update task fields |
| `DELETE` | `/api/tasks/{id}` | Delete a task |
| `PUT` | `/api/tasks/{id}/toggle` | Toggle task completion |
| **`POST`** | **`/api/generate-timeline`** | **🤖 AI: Generate task schedule from prompt** |

### AI Endpoint — `POST /api/generate-timeline`

**Request Body:**
```json
{
  "prompt": "I need to prepare and deliver a Python backend architecture presentation for my team in 3 days",
  "username": "Alex",
  "client_now": "2026-04-11T09:00"
}
```

**Response:**
```json
{
  "message": "✅ 6 tasks generated & saved!",
  "tasks": [
    {
      "id": 1,
      "title": "Research best practices for Python microservices",
      "description": "Review FastAPI docs, SOLID principles, and gather case studies",
      "duration_minutes": 90,
      "priority": "high",
      "start_time": "2026-04-11T09:05:00",
      "notif_awal": "⏰ Alex, waktunya deep research! Sesi riset architecture kamu sudah menanti. Buka tab dan mulai! 💻",
      "notif_galak": "🔥 Alex! Riset architecture belum kelar juga?! Presentasi 2 hari lagi, bukan 2 tahun. GAS SEKARANG!",
      "is_completed": false
    }
  ]
}
```

---

## 🧠 Technical Highlights for AI Engineers

### 1. Prompt Engineering
- **Dynamic context injection**: User's real timezone, name, and current datetime are injected into the system prompt at runtime.
- **Domain-aware few-shot examples**: 4 domain examples (coding, meetings, fitness, reading) in the system prompt guide the model to produce **contextually relevant** notifications — not generic ones.
- **JSON mode enforcement**: No external JSON mode API flag needed — the output schema is embedded directly in the prompt with escape-handled double braces `{{...}}`.

### 2. LLM Response Handling
```python
# Robust parsing pipeline
raw_text = response.text.strip()
raw_text = re.sub(r"^```(?:json)?\s*", "", raw_text)   # strip markdown fences
raw_text = re.sub(r"\s*```$", "", raw_text)             # strip closing fence
parsed  = json.loads(raw_text)                          # structured extraction
```

### 3. Time-Aware Task Scheduling
The AI generates `day_offset`, `start_hour`, and `start_minute` — relative values that the backend converts into absolute UTC datetimes using the client's local time as the anchor. Tasks in the past are automatically pushed 5 minutes into the future.

### 4. Frontend NLP — Context Detection Without LLM
A lightweight keyword classifier runs entirely client-side to detect task domain (code, work, study, fitness, read, design) from title + description text, selecting pre-built notification templates — avoiding unnecessary API calls for simple cases.

---

## 🔮 Roadmap

- [ ] **Streaming responses** — Stream Gemini output token-by-token to UI
- [ ] **RAG integration** — Allow users to upload documents for context-aware task planning
- [ ] **Multi-agent workflow** — Separate planner and critic agents for higher-quality schedules  
- [ ] **Calendar sync** — Google Calendar API integration
- [ ] **Vector memory** — Persist user preference patterns via embedding store (Pinecone/ChromaDB)
- [ ] **Speech input** — Web Speech API for hands-free task logging
- [ ] **Analytics dashboard** — Productivity trend visualization with mood history

---

## 👨‍💻 About the Developer

This project is part of my **AI Engineering portfolio**, demonstrating:

- ✅ **Production LLM integration** with Google Gemini (multi-turn prompting, JSON schema enforcement)
- ✅ **Full-stack AI product development** (FastAPI backend + Vanilla JS frontend)  
- ✅ **Robust AI output handling** (regex cleaning, JSON parsing, graceful error fallback)
- ✅ **Applied prompt engineering** (dynamic context injection, few-shot examples, output constraints)
- ✅ **PWA & browser API mastery** (Service Worker, Web Push, Page Visibility, Web Audio)
- ✅ **RESTful API design** with async FastAPI and SQLAlchemy ORM

> I am actively seeking **AI Engineer / ML Engineer / LLM Application Engineer** positions globally. This project reflects how I think about building user-facing AI products: with attention to prompt quality, system reliability, and genuine UX value.

📧 **Contact**: [mfebykhoirus@gmail.com](mailto:mfebykhoirus@gmail.com)  
🔗 **LinkedIn**: [linkedin.com/in/mfebykhoirusidqi](https://linkedin.com/in/mfebykhoirusidqi)  
🌐 **Portfolio**: [mfebykhoirusidqi.github.io](https://mfebykhoirusidqi.github.io/my_portofolio/)

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<div align="center">

**If this project demonstrates the kind of AI engineering you're looking for on your team, I'd love to connect.**

⭐ Star this repo if you found it interesting!

</div>