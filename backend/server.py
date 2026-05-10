from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os, io, uuid, logging, zipfile, bcrypt, jwt, requests
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Dict, Any

from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form, Request, Response, Query, Header
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image as RLImage
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = "HS256"
ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "admin@gardenia.com").lower()
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "Admin@123")
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
APP_NAME = os.environ.get("APP_NAME", "digital-vault-erp")
EMERGENT_KEY = os.environ.get("EMERGENT_LLM_KEY", "")
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("vault")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]
app = FastAPI(title="Digital Vault ERP")
api = APIRouter(prefix="/api")

# ---------- Storage ----------
_storage_key: Optional[str] = None
def init_storage():
    global _storage_key
    if _storage_key:
        return _storage_key
    if not EMERGENT_KEY:
        return None
    try:
        r = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
        r.raise_for_status()
        _storage_key = r.json()["storage_key"]
        return _storage_key
    except Exception as e:
        logger.error(f"Storage init failed: {e}")
        return None

def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    if not key:
        raise HTTPException(500, "Storage unavailable")
    r = requests.put(f"{STORAGE_URL}/objects/{path}",
                     headers={"X-Storage-Key": key, "Content-Type": content_type}, data=data, timeout=120)
    if r.status_code == 403:
        global _storage_key
        _storage_key = None
        key = init_storage()
        r = requests.put(f"{STORAGE_URL}/objects/{path}",
                         headers={"X-Storage-Key": key, "Content-Type": content_type}, data=data, timeout=120)
    r.raise_for_status()
    return r.json()

def get_object(path: str):
    key = init_storage()
    if not key:
        raise HTTPException(500, "Storage unavailable")
    r = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    if r.status_code == 403:
        global _storage_key
        _storage_key = None
        key = init_storage()
        r = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    r.raise_for_status()
    return r.content, r.headers.get("Content-Type", "application/octet-stream")

# ---------- Auth ----------
def hash_password(p): return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()
def verify_password(p, h):
    try: return bcrypt.checkpw(p.encode(), h.encode())
    except: return False

def create_access_token(uid, email):
    payload = {"sub": uid, "email": email, "exp": datetime.now(timezone.utc) + timedelta(hours=8), "type": "access"}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request, authorization: Optional[str] = Header(None)):
    token = request.cookies.get("access_token")
    if not token and authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
    if not token:
        raise HTTPException(401, "Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(401, "Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(401, "User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")

async def admin_only(user: dict = Depends(get_current_user)):
    if user.get("role") != "admin":
        raise HTTPException(403, "Permission Not Granted: Contact Priyanshu Rajput")
    return user

def require_perm(perm_key: str):
    async def _check(user: dict = Depends(get_current_user)):
        if user.get("role") == "admin":
            return user
        if not user.get("permissions", {}).get(perm_key, False):
            raise HTTPException(403, "Permission Not Granted: Contact Priyanshu Rajput")
        return user
    return _check

async def log_activity(user: dict, action: str, target_type: str = "", target_id: str = "", details: str = ""):
    try:
        await db.activity.insert_one({
            "id": str(uuid.uuid4()),
            "user_id": user.get("id"),
            "user_email": user.get("email"),
            "user_name": user.get("name"),
            "action": action, "target_type": target_type, "target_id": target_id,
            "details": details, "at": datetime.now(timezone.utc).isoformat(),
        })
    except Exception as e:
        logger.error(f"Activity log failed: {e}")

DEFAULT_SETTINGS = {
    "id": "default",
    "school_name": "Gardenia Public School",
    "school_tagline": "Digital Vault ERP",
    "login_title": "Sign in to the Vault",
    "login_subtitle": "Authorized personnel only. Use your administrator credentials.",
    "login_image_file_id": None,
    "school_logo_file_id": None,
    "id_prefix": "GPS-",
    "id_next_number": 1001,
    "id_padding": 4,
}

async def get_settings_doc():
    doc = await db.settings.find_one({"id": "default"}, {"_id": 0})
    if not doc:
        await db.settings.insert_one({**DEFAULT_SETTINGS, "created_at": datetime.now(timezone.utc).isoformat()})
        return {**DEFAULT_SETTINGS}
    return {**DEFAULT_SETTINGS, **doc}

async def next_staff_code() -> str:
    settings = await get_settings_doc()
    prefix = settings.get("id_prefix") or ""
    pad = settings.get("id_padding") or 0
    res = await db.settings.find_one_and_update(
        {"id": "default"},
        {"$inc": {"id_next_number": 1}},
        return_document=True,
    )
    n = (res or {}).get("id_next_number") or settings.get("id_next_number", 1001)
    # the inc made next_number = current+1 ; the code we just assigned should be (n-1)
    code_n = n - 1 if n else settings.get("id_next_number", 1001)
    if pad:
        return f"{prefix}{str(code_n).zfill(pad)}"
    return f"{prefix}{code_n}"

# ---------- Models ----------
class LoginIn(BaseModel):
    email: EmailStr; password: str

class UserPermissions(BaseModel):
    can_add_staff: bool = True
    can_edit_staff: bool = True
    can_delete_staff: bool = False
    can_view_records: bool = True
    can_backup: bool = False
    can_manage_users: bool = False
    can_restore: bool = False
    can_issue_docs: bool = False
    can_view_activity: bool = False

class UserCreate(BaseModel):
    email: EmailStr; password: str; name: str
    role: str = "staff"
    permissions: Optional[UserPermissions] = None

class UserUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    permissions: Optional[UserPermissions] = None
    password: Optional[str] = None

class OriginalDocItem(BaseModel):
    submitted: bool = False
    serial_no: Optional[str] = ""
    notes: Optional[str] = ""

class StaffOriginalDocs(BaseModel):
    marksheet: OriginalDocItem = OriginalDocItem()

class StaffDocuments(BaseModel):
    aadhaar: Optional[str] = None
    pan: Optional[str] = None
    passbook: Optional[str] = None
    marksheet: Optional[str] = None
    photo: Optional[str] = None

class StaffIn(BaseModel):
    model_config = {"extra": "allow"}
    full_name: str
    father_name: Optional[str] = ""
    mother_name: Optional[str] = ""
    dob: Optional[str] = ""
    gender: Optional[str] = ""
    phone: Optional[str] = ""
    email: Optional[str] = ""
    address: Optional[str] = ""
    branch: str = "Head"
    joining_date: Optional[str] = ""
    class_assigned: Optional[str] = ""
    monthly_salary: Optional[float] = 0
    aadhaar_no: Optional[str] = ""
    pan_no: Optional[str] = ""
    bank_name: Optional[str] = ""
    account_no: Optional[str] = ""
    ifsc_code: Optional[str] = ""
    status: str = "active"
    documents: StaffDocuments = StaffDocuments()
    original_docs: StaffOriginalDocs = StaffOriginalDocs()
    extra_fields: Dict[str, Any] = {}
    extra_docs: Dict[str, Any] = {}

class CustomField(BaseModel):
    id: str
    label: str
    type: str  # text|number|date|textarea|dropdown
    section: str = "identity"  # identity|financials
    required: bool = False
    options: List[str] = []

class CustomDocSlot(BaseModel):
    id: str
    label: str
    required: bool = False

class FormConfig(BaseModel):
    fields: List[CustomField] = []
    docs: List[CustomDocSlot] = []

class SettingsIn(BaseModel):
    school_name: Optional[str] = None
    school_tagline: Optional[str] = None
    login_title: Optional[str] = None
    login_subtitle: Optional[str] = None
    login_image_file_id: Optional[str] = None
    school_logo_file_id: Optional[str] = None
    id_prefix: Optional[str] = None
    id_next_number: Optional[int] = None
    id_padding: Optional[int] = None  # zero-pad width

class IssueDocIn(BaseModel):
    staff_id: str
    doc_type: str  # aadhaar | pan | passbook | marksheet | other
    reason: str
    expected_return: str  # date
    notes: Optional[str] = ""

# ---------- Auth Endpoints ----------
@api.post("/auth/login")
async def login(data: LoginIn, response: Response):
    email = data.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(data.password, user.get("password_hash", "")):
        raise HTTPException(401, "Invalid email or password")
    token = create_access_token(user["id"], email)
    response.set_cookie("access_token", token, httponly=True, secure=False, samesite="lax", max_age=28800, path="/")
    await log_activity(user, "login", "auth")
    return {"id": user["id"], "email": user["email"], "name": user["name"],
            "role": user["role"], "permissions": user.get("permissions", {}), "access_token": token}

@api.post("/auth/logout")
async def logout(response: Response, user: dict = Depends(get_current_user)):
    response.delete_cookie("access_token", path="/")
    await log_activity(user, "logout", "auth")
    return {"ok": True}

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)): return user

# ---------- Stats ----------
@api.get("/stats")
async def stats(user: dict = Depends(get_current_user)):
    total = await db.staff.count_documents({"is_deleted": False})
    active = await db.staff.count_documents({"is_deleted": False, "status": "active"})
    inactive = await db.staff.count_documents({"is_deleted": False, "status": "inactive"})
    deleted = await db.staff.count_documents({"is_deleted": True})
    docs = await db.files.count_documents({"is_deleted": False})
    # Pending = staff missing original_docs submission for any of 4 types
    pending = await db.staff.count_documents({"is_deleted": False, "$or": [
        {"original_docs.aadhaar.submitted": {"$ne": True}},
        {"original_docs.pan.submitted": {"$ne": True}},
        {"original_docs.passbook.submitted": {"$ne": True}},
        {"original_docs.marksheet.submitted": {"$ne": True}},
    ]})
    issued = await db.issued_docs.count_documents({"returned": False})
    return {"total_staff": total, "active": active, "inactive": inactive,
            "deleted": deleted, "total_documents": docs, "pending": pending, "issued": issued}

# ---------- Staff CRUD ----------
@api.post("/staff")
async def create_staff(payload: StaffIn, user: dict = Depends(require_perm("can_add_staff"))):
    now = datetime.now(timezone.utc).isoformat()
    sid = str(uuid.uuid4())
    code = await next_staff_code()
    doc = payload.model_dump()
    doc.update({"id": sid, "staff_code": code, "is_deleted": False,
                "created_at": now, "updated_at": now,
                "created_by": user["id"], "inactive_date": None})
    if doc.get("status") == "inactive":
        doc["inactive_date"] = now
    await db.staff.insert_one(doc)
    doc.pop("_id", None)
    await log_activity(user, "create_staff", "staff", sid, f"{code} - {payload.full_name}")
    return doc

@api.get("/staff")
async def list_staff(status: Optional[str] = Query(None), branch: Optional[str] = None,
                     deleted: bool = False, search: Optional[str] = None,
                     user: dict = Depends(require_perm("can_view_records"))):
    q: Dict[str, Any] = {"is_deleted": deleted}
    if status: q["status"] = status
    if branch: q["branch"] = branch
    if search: q["full_name"] = {"$regex": search, "$options": "i"}
    return await db.staff.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)

@api.get("/staff/{sid}")
async def get_staff(sid: str, user: dict = Depends(require_perm("can_view_records"))):
    s = await db.staff.find_one({"id": sid}, {"_id": 0})
    if not s: raise HTTPException(404, "Staff not found")
    return s

@api.patch("/staff/{sid}")
async def update_staff(sid: str, payload: StaffIn, user: dict = Depends(require_perm("can_edit_staff"))):
    now = datetime.now(timezone.utc).isoformat()
    existing = await db.staff.find_one({"id": sid})
    if not existing: raise HTTPException(404, "Staff not found")
    update = payload.model_dump()
    update["updated_at"] = now
    # auto-set inactive_date when toggling to inactive
    if update.get("status") == "inactive" and existing.get("status") != "inactive":
        update["inactive_date"] = now
    elif update.get("status") == "active":
        update["inactive_date"] = None
    await db.staff.update_one({"id": sid}, {"$set": update})
    s = await db.staff.find_one({"id": sid}, {"_id": 0})
    await log_activity(user, "update_staff", "staff", sid, payload.full_name)
    return s

@api.delete("/staff/{sid}")
async def soft_delete_staff(sid: str, user: dict = Depends(require_perm("can_delete_staff"))):
    res = await db.staff.update_one({"id": sid}, {"$set": {"is_deleted": True,
                                                           "deleted_at": datetime.now(timezone.utc).isoformat()}})
    if res.matched_count == 0: raise HTTPException(404, "Staff not found")
    await log_activity(user, "delete_staff", "staff", sid)
    return {"ok": True}

@api.post("/staff/{sid}/restore")
async def restore_staff(sid: str, user: dict = Depends(require_perm("can_restore"))):
    res = await db.staff.update_one({"id": sid}, {"$set": {"is_deleted": False}, "$unset": {"deleted_at": ""}})
    if res.matched_count == 0: raise HTTPException(404, "Staff not found")
    await log_activity(user, "restore_staff", "staff", sid)
    return {"ok": True}

@api.delete("/staff/{sid}/permanent")
async def permanent_delete(sid: str, user: dict = Depends(admin_only)):
    await db.staff.delete_one({"id": sid})
    await db.files.update_many({"staff_id": sid}, {"$set": {"is_deleted": True}})
    await log_activity(user, "purge_staff", "staff", sid)
    return {"ok": True}

# ---------- File Upload / List ----------
@api.post("/staff/{sid}/upload")
async def upload_file(sid: str, doc_type: str = Form(...), file: UploadFile = File(...),
                      user: dict = Depends(require_perm("can_edit_staff"))):
    if doc_type not in {"aadhaar", "pan", "passbook", "marksheet", "photo"}:
        raise HTTPException(400, "Invalid doc_type")
    staff = await db.staff.find_one({"id": sid})
    if not staff: raise HTTPException(404, "Staff not found")
    ext = (file.filename or "").rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else "bin"
    if ext not in {"pdf", "jpg", "jpeg", "png", "webp"}:
        raise HTTPException(400, "Only PDF/JPG/PNG/WEBP allowed")
    file_id = str(uuid.uuid4())
    branch = staff.get("branch", "Head").lower().replace(" ", "_")
    status_folder = staff.get("status", "active")
    path = f"{APP_NAME}/{branch}/{status_folder}/{sid}/{doc_type}_{file_id}.{ext}"
    data = await file.read()
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(400, "File too large (max 15MB)")
    result = put_object(path, data, file.content_type or "application/octet-stream")
    rec = {"id": file_id, "staff_id": sid, "doc_type": doc_type, "storage_path": result["path"],
           "original_filename": file.filename, "content_type": file.content_type,
           "size": result.get("size", len(data)), "is_deleted": False,
           "created_at": datetime.now(timezone.utc).isoformat()}
    await db.files.insert_one(rec)
    await db.staff.update_one({"id": sid}, {"$set": {f"documents.{doc_type}": file_id,
                                                     "updated_at": datetime.now(timezone.utc).isoformat()}})
    rec.pop("_id", None)
    await log_activity(user, f"upload_{doc_type}", "staff", sid, file.filename or "")
    return rec

@api.get("/staff/{sid}/files")
async def staff_files(sid: str, user: dict = Depends(require_perm("can_view_records"))):
    return await db.files.find({"staff_id": sid, "is_deleted": False}, {"_id": 0}).to_list(50)

@api.get("/files/{file_id}")
async def download_file(file_id: str, request: Request,
                        authorization: Optional[str] = Header(None),
                        auth: Optional[str] = Query(None)):
    token = request.cookies.get("access_token")
    if not token and authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
    if not token and auth: token = auth
    if not token: raise HTTPException(401, "Not authenticated")
    try: jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except: raise HTTPException(401, "Invalid token")
    rec = await db.files.find_one({"id": file_id, "is_deleted": False}, {"_id": 0})
    if not rec: raise HTTPException(404, "File not found")
    data, ct = get_object(rec["storage_path"])
    return Response(content=data, media_type=rec.get("content_type") or ct)

# ---------- Issued Documents ----------
@api.post("/issued-docs")
async def issue_doc(payload: IssueDocIn, user: dict = Depends(require_perm("can_issue_docs"))):
    staff = await db.staff.find_one({"id": payload.staff_id})
    if not staff: raise HTTPException(404, "Staff not found")
    rec = {
        "id": str(uuid.uuid4()),
        "staff_id": payload.staff_id, "staff_name": staff.get("full_name"),
        "doc_type": payload.doc_type, "reason": payload.reason,
        "expected_return": payload.expected_return, "notes": payload.notes,
        "issued_at": datetime.now(timezone.utc).isoformat(),
        "issued_by": user.get("name"), "issued_by_id": user.get("id"),
        "returned": False, "returned_at": None,
    }
    await db.issued_docs.insert_one(rec)
    rec.pop("_id", None)
    await log_activity(user, "issue_doc", "issued_doc", rec["id"], f"{payload.doc_type} to {staff.get('full_name')}")
    return rec

@api.get("/issued-docs")
async def list_issued(returned: Optional[bool] = None, user: dict = Depends(require_perm("can_view_records"))):
    q: Dict[str, Any] = {}
    if returned is not None: q["returned"] = returned
    return await db.issued_docs.find(q, {"_id": 0}).sort("issued_at", -1).to_list(500)

@api.post("/issued-docs/{iid}/return")
async def return_doc(iid: str, user: dict = Depends(require_perm("can_issue_docs"))):
    rec = await db.issued_docs.find_one({"id": iid})
    if not rec: raise HTTPException(404, "Not found")
    if rec.get("returned"): raise HTTPException(400, "Already returned")
    now = datetime.now(timezone.utc).isoformat()
    await db.issued_docs.update_one({"id": iid}, {"$set": {"returned": True, "returned_at": now,
                                                            "returned_by": user.get("name")}})
    updated = await db.issued_docs.find_one({"id": iid}, {"_id": 0})
    await log_activity(user, "return_doc", "issued_doc", iid)
    return updated

# ---------- Activity ----------
@api.get("/activity")
async def list_activity(user_id: Optional[str] = None, action: Optional[str] = None,
                        limit: int = 200, _: dict = Depends(admin_only)):
    q: Dict[str, Any] = {}
    if user_id: q["user_id"] = user_id
    if action: q["action"] = action
    return await db.activity.find(q, {"_id": 0}).sort("at", -1).to_list(min(limit, 1000))

# ---------- Backup with PDF ----------
def _staff_pdf_bytes(s: dict, photo_bytes: Optional[bytes] = None) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=15*mm, rightMargin=15*mm,
                            topMargin=15*mm, bottomMargin=15*mm)
    styles = getSampleStyleSheet()
    h = ParagraphStyle("h", parent=styles["Heading1"], fontSize=18, textColor=colors.HexColor("#1a3c5a"))
    sub = ParagraphStyle("s", parent=styles["Normal"], fontSize=9, textColor=colors.grey)
    story = [Paragraph("GARDENIA PUBLIC SCHOOL", h),
             Paragraph("Digital Vault — Staff Record", sub), Spacer(1, 8)]
    head = [[]]
    if photo_bytes:
        try:
            img = RLImage(io.BytesIO(photo_bytes), width=30*mm, height=36*mm)
            head[0].append(img)
        except Exception: pass
    head[0].append(Paragraph(f"<b>{s.get('full_name','')}</b><br/>{s.get('branch','')} Branch · {s.get('status','')}<br/>ID: {s.get('id','')}", styles["Normal"]))
    t = Table(head, colWidths=[35*mm, 130*mm])
    t.setStyle(TableStyle([("VALIGN",(0,0),(-1,-1),"TOP")]))
    story.append(t); story.append(Spacer(1, 10))
    rows = [
        ["Father", s.get("father_name",""), "Mother", s.get("mother_name","")],
        ["DOB", s.get("dob",""), "Gender", s.get("gender","")],
        ["Phone", s.get("phone",""), "Email", s.get("email","")],
        ["Joining", s.get("joining_date",""), "Class", s.get("class_assigned","")],
        ["Salary", f"₹ {s.get('monthly_salary','')}", "Status", s.get("status","")],
        ["Aadhaar No", s.get("aadhaar_no",""), "PAN No", s.get("pan_no","")],
        ["Bank", s.get("bank_name",""), "A/C No", s.get("account_no","")],
        ["IFSC", s.get("ifsc_code",""), "Inactive Date", s.get("inactive_date","") or "—"],
        ["Address", s.get("address",""), "", ""],
    ]
    tbl = Table(rows, colWidths=[30*mm, 60*mm, 30*mm, 60*mm])
    tbl.setStyle(TableStyle([
        ("FONTSIZE",(0,0),(-1,-1),9),
        ("BACKGROUND",(0,0),(0,-1),colors.HexColor("#f1f5f9")),
        ("BACKGROUND",(2,0),(2,-1),colors.HexColor("#f1f5f9")),
        ("GRID",(0,0),(-1,-1),0.3,colors.HexColor("#cbd5e1")),
        ("VALIGN",(0,0),(-1,-1),"MIDDLE"), ("LEFTPADDING",(0,0),(-1,-1),6),
        ("TOPPADDING",(0,0),(-1,-1),5), ("BOTTOMPADDING",(0,0),(-1,-1),5),
    ]))
    story.append(tbl); story.append(Spacer(1, 8))
    od = s.get("original_docs", {}) or {}
    od_rows = [["Document", "Submitted", "Serial / Roll No", "Notes"]]
    item = od.get("marksheet", {}) or {}
    od_rows.append(["MARKSHEET", "Yes" if item.get("submitted") else "No",
                    item.get("serial_no",""), item.get("notes","")])
    od_t = Table(od_rows, colWidths=[35*mm, 25*mm, 55*mm, 65*mm])
    od_t.setStyle(TableStyle([
        ("FONTSIZE",(0,0),(-1,-1),9),
        ("BACKGROUND",(0,0),(-1,0),colors.HexColor("#1a3c5a")),
        ("TEXTCOLOR",(0,0),(-1,0),colors.white),
        ("GRID",(0,0),(-1,-1),0.3,colors.HexColor("#cbd5e1")),
    ]))
    story.append(Paragraph("<b>Original Documents Submitted</b>", styles["Heading4"]))
    story.append(od_t)
    story.append(Spacer(1, 12))
    story.append(Paragraph("DEVELOPED BY PR TECH SRIJAN", sub))
    doc.build(story)
    return buf.getvalue()

@api.get("/backup/zip")
async def backup_zip(branch: Optional[str] = None, status: Optional[str] = None,
                     user: dict = Depends(require_perm("can_backup"))):
    q: Dict[str, Any] = {"is_deleted": False}
    if branch: q["branch"] = branch
    if status: q["status"] = status
    staff_list = await db.staff.find(q, {"_id": 0}).to_list(5000)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        import csv
        manifest = io.StringIO()
        w = csv.writer(manifest)
        w.writerow(["id","full_name","branch","status","phone","email","joining_date","inactive_date",
                    "class_assigned","monthly_salary","aadhaar_no","pan_no","bank_name","account_no","ifsc_code"])
        for s in staff_list:
            w.writerow([s.get("id"), s.get("full_name"), s.get("branch"), s.get("status"),
                        s.get("phone"), s.get("email"), s.get("joining_date"), s.get("inactive_date"),
                        s.get("class_assigned"), s.get("monthly_salary"), s.get("aadhaar_no"),
                        s.get("pan_no"), s.get("bank_name"), s.get("account_no"), s.get("ifsc_code")])
        zf.writestr("staff_manifest.csv", manifest.getvalue())
        for s in staff_list:
            sid = s["id"]
            folder = f"{s.get('branch','Head')}/{s.get('status','active')}/{s.get('full_name','staff')}_{sid[:8]}"
            photo_bytes = None
            files = await db.files.find({"staff_id": sid, "is_deleted": False}, {"_id": 0}).to_list(50)
            for f in files:
                try:
                    data, _ct = get_object(f["storage_path"])
                    if f["doc_type"] == "photo":
                        photo_bytes = data
                    name = f"{f['doc_type']}_{f.get('original_filename','file')}"
                    zf.writestr(f"{folder}/{name}", data)
                except Exception as e:
                    logger.error(f"Skip file {f['id']}: {e}")
            try:
                pdf = _staff_pdf_bytes(s, photo_bytes)
                zf.writestr(f"{folder}/_staff_details.pdf", pdf)
            except Exception as e:
                logger.error(f"PDF gen failed for {sid}: {e}")
    buf.seek(0)
    fname = f"vault_backup_{datetime.now().strftime('%Y%m%d_%H%M%S')}.zip"
    await log_activity(user, "download_backup", "backup")
    return StreamingResponse(buf, media_type="application/zip",
                             headers={"Content-Disposition": f'attachment; filename="{fname}"'})

# ---------- Settings (Admin Control Panel) ----------
@api.get("/settings")
async def get_settings(_: dict = Depends(get_current_user)):
    return await get_settings_doc()

@api.put("/settings")
async def update_settings(payload: SettingsIn, admin: dict = Depends(admin_only)):
    update = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not update:
        raise HTTPException(400, "Nothing to update")
    await get_settings_doc()  # ensure doc exists
    await db.settings.update_one({"id": "default"}, {"$set": update})
    await log_activity(admin, "update_settings", "settings")
    return await get_settings_doc()

@api.post("/settings/upload-image")
async def upload_settings_image(slot: str = Form(...), file: UploadFile = File(...),
                                admin: dict = Depends(admin_only)):
    if slot not in {"login_image", "school_logo"}:
        raise HTTPException(400, "Invalid slot")
    ext = (file.filename or "").rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else "bin"
    if ext not in {"jpg", "jpeg", "png", "webp"}:
        raise HTTPException(400, "Only image files allowed")
    file_id = str(uuid.uuid4())
    path = f"{APP_NAME}/branding/{slot}_{file_id}.{ext}"
    data = await file.read()
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(400, "Max 8MB")
    result = put_object(path, data, file.content_type or "image/png")
    rec = {"id": file_id, "staff_id": None, "doc_type": f"branding:{slot}",
           "storage_path": result["path"], "original_filename": file.filename,
           "content_type": file.content_type, "size": result.get("size", len(data)),
           "is_deleted": False, "created_at": datetime.now(timezone.utc).isoformat()}
    await db.files.insert_one(rec)
    field = "login_image_file_id" if slot == "login_image" else "school_logo_file_id"
    await get_settings_doc()
    await db.settings.update_one({"id": "default"}, {"$set": {field: file_id}})
    rec.pop("_id", None)
    await log_activity(admin, f"upload_{slot}", "settings", file_id)
    return {"file_id": file_id, "field": field}

@api.get("/public/branding")
async def public_branding():
    s = await get_settings_doc()
    return {
        "school_name": s.get("school_name"),
        "school_tagline": s.get("school_tagline"),
        "login_title": s.get("login_title"),
        "login_subtitle": s.get("login_subtitle"),
        "login_image_file_id": s.get("login_image_file_id"),
        "school_logo_file_id": s.get("school_logo_file_id"),
    }

@api.get("/public/files/{file_id}")
async def public_file(file_id: str):
    rec = await db.files.find_one({"id": file_id, "is_deleted": False}, {"_id": 0})
    if not rec:
        raise HTTPException(404, "File not found")
    if not (rec.get("doc_type") or "").startswith("branding:"):
        raise HTTPException(403, "Not public")
    data, ct = get_object(rec["storage_path"])
    return Response(content=data, media_type=rec.get("content_type") or ct)

# ---------- Form Configuration (admin) ----------
@api.get("/form-config")
async def get_form_config(_: dict = Depends(get_current_user)):
    cfg = await db.form_config.find_one({"id": "default"}, {"_id": 0})
    if not cfg:
        cfg = {"id": "default", "fields": [], "docs": []}
    return cfg

@api.put("/form-config")
async def set_form_config(payload: FormConfig, admin: dict = Depends(admin_only)):
    doc = {"id": "default", "fields": [f.model_dump() for f in payload.fields],
           "docs": [d.model_dump() for d in payload.docs],
           "updated_at": datetime.now(timezone.utc).isoformat()}
    await db.form_config.update_one({"id": "default"}, {"$set": doc}, upsert=True)
    await log_activity(admin, "update_form_config", "config")
    doc.pop("_id", None)
    return doc

# ---------- Custom Doc Upload ----------
@api.post("/staff/{sid}/upload-extra")
async def upload_extra_doc(sid: str, slot_id: str = Form(...), file: UploadFile = File(...),
                           user: dict = Depends(require_perm("can_edit_staff"))):
    staff = await db.staff.find_one({"id": sid})
    if not staff: raise HTTPException(404, "Staff not found")
    ext = (file.filename or "").rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else "bin"
    if ext not in {"pdf", "jpg", "jpeg", "png", "webp"}:
        raise HTTPException(400, "Only PDF/JPG/PNG/WEBP allowed")
    file_id = str(uuid.uuid4())
    branch = staff.get("branch", "Head").lower().replace(" ", "_")
    status_folder = staff.get("status", "active")
    path = f"{APP_NAME}/{branch}/{status_folder}/{sid}/extra_{slot_id}_{file_id}.{ext}"
    data = await file.read()
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(400, "File too large")
    result = put_object(path, data, file.content_type or "application/octet-stream")
    rec = {"id": file_id, "staff_id": sid, "doc_type": f"extra:{slot_id}",
           "storage_path": result["path"], "original_filename": file.filename,
           "content_type": file.content_type, "size": result.get("size", len(data)),
           "is_deleted": False, "created_at": datetime.now(timezone.utc).isoformat()}
    await db.files.insert_one(rec)
    await db.staff.update_one({"id": sid}, {"$set": {f"extra_docs.{slot_id}": file_id,
                                                     "updated_at": datetime.now(timezone.utc).isoformat()}})
    rec.pop("_id", None)
    await log_activity(user, "upload_extra_doc", "staff", sid, f"{slot_id}:{file.filename or ''}")
    return rec

# ---------- User Control ----------
@api.get("/users")
async def list_users(_: dict = Depends(admin_only)):
    return await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(500)

@api.post("/users")
async def create_user(payload: UserCreate, admin: dict = Depends(admin_only)):
    email = payload.email.lower()
    if await db.users.find_one({"email": email}): raise HTTPException(400, "Email already exists")
    perms = (payload.permissions or UserPermissions()).model_dump()
    doc = {"id": str(uuid.uuid4()), "email": email, "name": payload.name,
           "role": payload.role, "password_hash": hash_password(payload.password),
           "permissions": perms, "created_at": datetime.now(timezone.utc).isoformat()}
    await db.users.insert_one(doc)
    doc.pop("_id", None); doc.pop("password_hash", None)
    await log_activity(admin, "create_user", "user", doc["id"], email)
    return doc

@api.patch("/users/{uid}")
async def update_user(uid: str, payload: UserUpdate, admin: dict = Depends(admin_only)):
    update: Dict[str, Any] = {}
    if payload.name is not None: update["name"] = payload.name
    if payload.role is not None: update["role"] = payload.role
    if payload.permissions is not None: update["permissions"] = payload.permissions.model_dump()
    if payload.password: update["password_hash"] = hash_password(payload.password)
    if not update: raise HTTPException(400, "Nothing to update")
    res = await db.users.update_one({"id": uid}, {"$set": update})
    if res.matched_count == 0: raise HTTPException(404, "User not found")
    u = await db.users.find_one({"id": uid}, {"_id": 0, "password_hash": 0})
    await log_activity(admin, "update_user", "user", uid)
    return u

@api.delete("/users/{uid}")
async def delete_user(uid: str, admin: dict = Depends(admin_only)):
    if admin["id"] == uid: raise HTTPException(400, "Cannot delete yourself")
    res = await db.users.delete_one({"id": uid})
    if res.deleted_count == 0: raise HTTPException(404, "User not found")
    await log_activity(admin, "delete_user", "user", uid)
    return {"ok": True}

# ---------- Startup ----------
@app.on_event("startup")
async def on_start():
    await db.users.create_index("email", unique=True)
    await db.staff.create_index("id", unique=True)
    await db.files.create_index("id", unique=True)
    await db.issued_docs.create_index("id", unique=True)
    await db.activity.create_index([("at", -1)])
    await db.settings.create_index("id", unique=True)
    init_storage()
    await get_settings_doc()
    existing = await db.users.find_one({"email": ADMIN_EMAIL})
    if not existing:
        await db.users.insert_one({"id": str(uuid.uuid4()), "email": ADMIN_EMAIL,
            "name": "Administrator", "role": "admin",
            "password_hash": hash_password(ADMIN_PASSWORD),
            "permissions": UserPermissions(can_manage_users=True, can_delete_staff=True,
                can_backup=True, can_restore=True, can_issue_docs=True, can_view_activity=True).model_dump(),
            "created_at": datetime.now(timezone.utc).isoformat()})
    elif not verify_password(ADMIN_PASSWORD, existing.get("password_hash", "")):
        await db.users.update_one({"email": ADMIN_EMAIL},
            {"$set": {"password_hash": hash_password(ADMIN_PASSWORD)}})

@app.on_event("shutdown")
async def shutdown_db_client(): client.close()

app.include_router(api)
app.add_middleware(CORSMiddleware, allow_credentials=True,
                   allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
                   allow_methods=["*"], allow_headers=["*"])
