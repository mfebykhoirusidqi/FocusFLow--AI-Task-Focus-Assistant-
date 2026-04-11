"""
==========================================================
  FocusFlow — FastAPI Backend
==========================================================
  HOW TO RUN:
    1. Install deps:  pip install -r requirements.txt
    2. Set env var:   set GEMINI_API_KEY=your_key_here
    3. Start server:  uvicorn main:app --reload --port 8000
    4. Open browser:  http://localhost:8000
==========================================================
"""

import os
import json
import re
from datetime import datetime, timedelta
from typing import Optional, List

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse

from sqlalchemy import create_engine, Column, Integer, String, Boolean, DateTime, Text
from sqlalchemy.orm import declarative_base, sessionmaker

from google import genai
from dotenv import load_dotenv

# ── Load environment variables ──────────────────────────
load_dotenv()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")

# ── Configure Gemini Client ─────────────────────────────
gemini_client = None
if GEMINI_API_KEY:
    gemini_client = genai.Client(api_key=GEMINI_API_KEY)

# ── Database Setup ──────────────────────────────────────
DATABASE_URL = "sqlite:///./focusflow.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class Task(Base):
    """SQLAlchemy model for the tasks table."""
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, default="")
    duration_minutes = Column(Integer, default=30)
    priority = Column(String(20), default="medium")  # low, medium, high
    start_time = Column(DateTime, nullable=True)
    is_completed = Column(Boolean, default=False)
    notif_awal = Column(Text, default="")       # Gentle reminder
    notif_galak = Column(Text, default="")       # Savage sarcastic reminder
    created_at = Column(DateTime, default=datetime.utcnow)


# Create tables on startup
Base.metadata.create_all(bind=engine)

# ── FastAPI App ─────────────────────────────────────────
app = FastAPI(title="FocusFlow API", version="1.0.0")

# CORS — allow all origins for local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve static files (HTML, JS, CSS, icons)
app.mount("/static", StaticFiles(directory="static"), name="static")


# ── Helper: DB session dependency ───────────────────────
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ── Routes ──────────────────────────────────────────────

@app.get("/")
async def serve_index():
    """Serve the main PWA page."""
    return FileResponse("static/index.html")


@app.get("/manifest.json")
async def serve_manifest():
    """Serve PWA manifest."""
    return FileResponse("static/manifest.json")


@app.get("/service-worker.js")
async def serve_sw():
    """Service worker must be served from root scope."""
    return FileResponse("static/service-worker.js", media_type="application/javascript")


# ── CRUD: Tasks ─────────────────────────────────────────

@app.get("/api/tasks", response_class=JSONResponse)
async def get_tasks():
    """Get all tasks, ordered by start_time."""
    db = SessionLocal()
    try:
        tasks = db.query(Task).order_by(Task.start_time.asc()).all()
        return [_task_to_dict(t) for t in tasks]
    finally:
        db.close()


@app.get("/api/tasks/today", response_class=JSONResponse)
async def get_today_tasks():
    """Get tasks for today."""
    db = SessionLocal()
    try:
        today_start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
        today_end = today_start + timedelta(days=1)
        tasks = (
            db.query(Task)
            .filter(Task.start_time >= today_start, Task.start_time < today_end)
            .order_by(Task.start_time.asc())
            .all()
        )
        return [_task_to_dict(t) for t in tasks]
    finally:
        db.close()


@app.post("/api/tasks", response_class=JSONResponse)
async def create_task(request: Request):
    """Create a single task manually."""
    data = await request.json()
    db = SessionLocal()
    try:
        task = Task(
            title=data.get("title", "Untitled Task"),
            description=data.get("description", ""),
            duration_minutes=data.get("duration_minutes", 30),
            priority=data.get("priority", "medium"),
            start_time=_parse_datetime(data.get("start_time")),
            is_completed=data.get("is_completed", False),
            notif_awal=data.get("notif_awal", f"⏰ Waktunya ngerjain: {data.get('title', 'tugas')}!"),
            notif_galak=data.get("notif_galak", f"🔥 WOI! '{data.get('title', 'tugas')}' belum kelar! Mau telat lulus?!"),
        )
        db.add(task)
        db.commit()
        db.refresh(task)
        return _task_to_dict(task)
    finally:
        db.close()


@app.put("/api/tasks/{task_id}", response_class=JSONResponse)
async def update_task(task_id: int, request: Request):
    """Update a task by ID."""
    data = await request.json()
    db = SessionLocal()
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")

        for key in ["title", "description", "duration_minutes", "priority",
                     "is_completed", "notif_awal", "notif_galak"]:
            if key in data:
                setattr(task, key, data[key])
        if "start_time" in data:
            task.start_time = _parse_datetime(data["start_time"])

        db.commit()
        db.refresh(task)
        return _task_to_dict(task)
    finally:
        db.close()


@app.delete("/api/tasks/{task_id}")
async def delete_task(task_id: int):
    """Delete a task by ID."""
    db = SessionLocal()
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")
        db.delete(task)
        db.commit()
        return {"message": "Task deleted", "id": task_id}
    finally:
        db.close()


@app.put("/api/tasks/{task_id}/toggle", response_class=JSONResponse)
async def toggle_task(task_id: int):
    """Toggle task completion status."""
    db = SessionLocal()
    try:
        task = db.query(Task).filter(Task.id == task_id).first()
        if not task:
            raise HTTPException(status_code=404, detail="Task not found")
        task.is_completed = not task.is_completed
        db.commit()
        db.refresh(task)
        return _task_to_dict(task)
    finally:
        db.close()


# ── AI Timeline Generator ──────────────────────────────

SYSTEM_PROMPT_TEMPLATE = """Kamu adalah asisten produktivitas personal bernama 'FocusFlow' — cerdas, sedikit galak, sarkas tapi tulus peduli.
Nama pengguna yang kamu bantu adalah: {username}.

TUGAS UTAMA:
Pecah goal/tugas yang diberikan user menjadi sub-tugas harian yang realistis dan terukur.

ATURAN PENTING:
1. BACA dan PAHAMI konteks tugas user terlebih dahulu (koding, kerja, olahraga, belajar, desain, dll).
2. Sesuaikan 'notif_awal' dan 'notif_galak' dengan KONTEKS NYATA dari tugas tersebut — jangan pakai referensi skripsi/mahasiswa kalau tugasnya tidak berkaitan.
3. Selalu sebut nama {username} dalam notifikasi.
4. 'notif_awal' = pengingat hangat, motivasi yang relevan dengan jenis tugas.
5. 'notif_galak' = peringatan sarkas & galak yang relevan konteks, bukan selalu soal "telat lulus".

CONTOH KONTEKS & NOTIFIKASI:
- Koding Python untuk perusahaan:
  notif_awal: "⏰ {username}, waktunya fokus ngoding! Session Python kamu udah menanti. Coffee dulu, terus gas! 💻"
  notif_galak: "🔥 {username}! Kode Python-mu belum kelar?! Deadline sprint nggak peduli kamu lagi rebahan. GAS SEKARANG!"

- Meeting presentasi:
  notif_awal: "⏰ {username}, 15 menit lagi presentasi! Pastikan slide kamu siap dan napas kamu tenang ya! 💼"
  notif_galak: "🔥 {username}! Belum siap presentasi?! Klien/atasan kamu udah nunggu di ruang meeting tuh!"

- Olahraga:
  notif_awal: "⏰ {username}, waktunya gerak badan! Sesi gym/olahraga kamu udah nungguin. Yuk buktiin! 💪"
  notif_galak: "🔥 {username}! Skip olahraga lagi?! Badan sehat itu investasi, bukan beban. Gerak SEKARANG!"

- Membaca/riset:
  notif_awal: "⏰ {username}, saatnya ekspansi pengetahuan! Sesi baca kamu udah mulai. Let's go! 📚"
  notif_galak: "🔥 {username}! Masih nggak baca?! Orang sukses baca rata-rata 1 jam sehari. Kamu pilih scrolling doang?"

Return ONLY valid JSON in this exact format (no markdown, no code fences):
{{
  "tasks": [
    {{
      "title": "string — judul sub-tugas yang spesifik",
      "description": "string — deskripsi singkat apa yang harus dilakukan",
      "duration_minutes": number,
      "priority": "low" | "medium" | "high",
      "day_offset": number (0 = hari ini, 1 = besok, dst.),
      "start_hour": number (jam mulai, 0-23),
      "start_minute": number (menit mulai, 0-59),
      "notif_awal": "string — pengingat motivasi yang relevan konteks, sebut nama {username}",
      "notif_galak": "string — peringatan galak & sarkas sesuai konteks tugas, sebut nama {username}"
    }}
  ]
}}"""


@app.post("/api/generate-timeline", response_class=JSONResponse)
async def generate_timeline(request: Request):
    """Use Gemini to generate a task timeline from a user prompt."""
    if not GEMINI_API_KEY or not gemini_client:
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY not configured. Set it in .env or environment.")

    data = await request.json()
    user_prompt = data.get("prompt", "")
    username = data.get("username", "User")
    # Client sends its local datetime so AI-generated times align with user's timezone
    client_now_str = data.get("client_now", None)
    if not user_prompt.strip():
        raise HTTPException(status_code=400, detail="Prompt cannot be empty")

    # Parse the client's current local time (ISO 8601 format from JS)
    if client_now_str:
        try:
            client_now = datetime.fromisoformat(client_now_str)
        except Exception:
            client_now = datetime.now()
    else:
        client_now = datetime.now()

    client_now = client_now.replace(second=0, microsecond=0)

    # Build personalized system prompt with current time context
    current_time_info = client_now.strftime('%A, %d %B %Y — pukul %H:%M')
    system_prompt = SYSTEM_PROMPT_TEMPLATE.format(username=username)
    # Append real-time context so AI schedules tasks realistically
    time_context = f"\n\nINFO WAKTU SEKARANG: {current_time_info}. Jadwalkan semua sub-tugas MULAI dari waktu ini atau setelahnya. Gunakan start_hour dan start_minute yang realistis sesuai jam nyata user sekarang, dan sesuaikan day_offset (0 = hari ini, 1 = besok, dst)."
    system_prompt_full = system_prompt + time_context

    try:
        response = gemini_client.models.generate_content(
            model="gemini-2.5-flash",
            contents=[
                {"role": "user", "parts": [{"text": system_prompt_full}]},
                {"role": "model", "parts": [{"text": "Understood. I will schedule tasks starting from the user's current local time and return only valid JSON."}]},
                {"role": "user", "parts": [{"text": user_prompt}]},
            ],
        )

        raw_text = response.text.strip()
        # Strip markdown code fences if Gemini wraps them
        raw_text = re.sub(r"^```(?:json)?\s*", "", raw_text)
        raw_text = re.sub(r"\s*```$", "", raw_text)

        parsed = json.loads(raw_text)
        task_list = parsed.get("tasks", [])

        # Save each generated task to DB
        db = SessionLocal()
        saved_tasks = []
        try:
            now_base = client_now
            for t in task_list:
                day_offset = t.get("day_offset", 0)
                start_hour = t.get("start_hour", now_base.hour)
                start_minute = t.get("start_minute", 0)
                start_dt = (now_base + timedelta(days=day_offset)).replace(
                    hour=start_hour, minute=start_minute, second=0, microsecond=0
                )
                # Safety: if generated time is in the past for today, push ≥5 min into future
                if day_offset == 0 and start_dt <= now_base:
                    start_dt = now_base + timedelta(minutes=5)

                task = Task(
                    title=t.get("title", "AI Task"),
                    description=t.get("description", ""),
                    duration_minutes=t.get("duration_minutes", 60),
                    priority=t.get("priority", "medium"),
                    start_time=start_dt,
                    is_completed=False,
                    notif_awal=t.get("notif_awal", ""),
                    notif_galak=t.get("notif_galak", ""),
                )
                db.add(task)
                db.commit()
                db.refresh(task)
                saved_tasks.append(_task_to_dict(task))
            return {"message": f"✅ {len(saved_tasks)} tasks generated & saved!", "tasks": saved_tasks}
        finally:
            db.close()

    except json.JSONDecodeError as e:
        raise HTTPException(status_code=502, detail=f"Gemini returned invalid JSON: {str(e)}\nRaw: {raw_text[:500]}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI generation failed: {str(e)}")


# ── Helpers ─────────────────────────────────────────────

def _task_to_dict(task: Task) -> dict:
    """Convert a Task ORM object to a JSON-safe dictionary."""
    return {
        "id": task.id,
        "title": task.title,
        "description": task.description,
        "duration_minutes": task.duration_minutes,
        "priority": task.priority,
        "start_time": task.start_time.isoformat() if task.start_time else None,
        "is_completed": task.is_completed,
        "notif_awal": task.notif_awal,
        "notif_galak": task.notif_galak,
        "created_at": task.created_at.isoformat() if task.created_at else None,
    }


def _parse_datetime(value: Optional[str]) -> Optional[datetime]:
    """Parse an ISO datetime string safely."""
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00").replace("+00:00", ""))
    except (ValueError, AttributeError):
        return None
