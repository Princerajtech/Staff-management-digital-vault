from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import io
import uuid
import logging
import zipfile
import bcrypt
import jwt
import requests
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Dict, Any

from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form, Request, Response, Query, Header
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

# ---------- Config ----------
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

def init_storage() -> Optional[str]:
    global _storage_key
    if _storage_key:
        return _storage_key
    if not EMERGENT_KEY:
        logger.warning("EMERGENT_LLM_KEY not set, storage disabled")
        return None
    try:
        r = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
        r.raise_for_status()
        _storage_key = r.json()["storage_key"]
        logger.info("Storage initialized")
        return _storage_key
    except Exception as e:
        logger.error(f"Storage init failed: {e}")
        return None

def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    if not key:
        raise HTTPException(status_code=500, detail="Storage unavailable")
    r = requests.put(f"{STORAGE_URL}/objects/{path}",
                     headers={"X-Storage-Key": key, "Content-Type": content_type},
                     data=data, timeout=120)
    if r.status_code == 403:
        # re-init
        global _storage_key
        _storage_key = None
        key = init_storage()
        r = requests.put(f"{STORAGE_URL}/objects/{path}",
                         headers={"X-Storage-Key": key, "Content-Type": content_type},
                         data=data, timeout=120)
    r.raise_for_status()
    return r.json()

def get_object(path: str):
    key = init_storage()
    if not key:
        raise HTTPException(status_code=500, detail="Storage unavailable")
    r = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    if r.status_code == 403:
        global _storage_key
        _storage_key = None
        key = init_storage()
        r = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    r.raise_for_status()
    return r.content, r.headers.get("Content-Type", "application/octet-stream")

# ---------- Auth helpers ----------
def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()

def verify_password(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False

def create_access_token(uid: str, email: str) -> str:
    payload = {"sub": uid, "email": email,
               "exp": datetime.now(timezone.utc) + timedelta(hours=8),
               "type": "access"}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request, authorization: Optional[str] = Header(None)) -> dict:
    token = request.cookies.get("access_token")
    if not token and authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def admin_only(user: dict = Depends(get_current_user)):
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Permission Not Granted: Contact Priyanshu Rajput")
    return user

# ---------- Models ----------
class LoginIn(BaseModel):
    email: EmailStr
    password: str

class UserPermissions(BaseModel):
    can_add_staff: bool = True
    can_edit_staff: bool = True
    can_delete_staff: bool = True
    can_view_records: bool = True
    can_backup: bool = True
    can_manage_users: bool = False
    can_restore: bool = True

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: str = "staff"
    permissions: Optional[UserPermissions] = None

class UserUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    permissions: Optional[UserPermissions] = None
    password: Optional[str] = None

class StaffDocuments(BaseModel):
    aadhaar: Optional[str] = None
    pan: Optional[str] = None
    passbook: Optional[str] = None
    marksheet: Optional[str] = None
    photo: Optional[str] = None

class StaffIn(BaseModel):
    # identity
    full_name: str
    father_name: Optional[str] = ""
    mother_name: Optional[str] = ""
    dob: Optional[str] = ""
    gender: Optional[str] = ""
    phone: Optional[str] = ""
    email: Optional[str] = ""
    address: Optional[str] = ""
    # financials
    branch: str = "Head"  # Head | New
    joining_date: Optional[str] = ""
    class_assigned: Optional[str] = ""
    monthly_salary: Optional[float] = 0
    aadhaar_no: Optional[str] = ""
    pan_no: Optional[str] = ""
    bank_name: Optional[str] = ""
    account_no: Optional[str] = ""
    ifsc_code: Optional[str] = ""
    # status
    status: str = "active"  # active | inactive
    documents: StaffDocuments = StaffDocuments()

class StaffOut(StaffIn):
    id: str
    is_deleted: bool = False
    created_at: str
    updated_at: str

# ---------- Auth Endpoints ----------
@api.post("/auth/login")
async def login(data: LoginIn, response: Response):
    email = data.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(data.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"], email)
    response.set_cookie(key="access_token", value=token, httponly=True, secure=False,
                        samesite="lax", max_age=28800, path="/")
    return {"id": user["id"], "email": user["email"], "name": user["name"],
            "role": user["role"], "permissions": user.get("permissions", {}),
            "access_token": token}

@api.post("/auth/logout")
async def logout(response: Response, _: dict = Depends(get_current_user)):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user

# ---------- Stats ----------
@api.get("/stats")
async def stats(user: dict = Depends(get_current_user)):
    total = await db.staff.count_documents({"is_deleted": False})
    active = await db.staff.count_documents({"is_deleted": False, "status": "active"})
    inactive = await db.staff.count_documents({"is_deleted": False, "status": "inactive"})
    deleted = await db.staff.count_documents({"is_deleted": True})
    docs = await db.files.count_documents({"is_deleted": False})
    pending = await db.staff.count_documents({"is_deleted": False, "$or": [
        {"documents.aadhaar": {"$in": [None, ""]}},
        {"documents.pan": {"$in": [None, ""]}},
        {"documents.passbook": {"$in": [None, ""]}},
        {"documents.marksheet": {"$in": [None, ""]}},
    ]})
    return {"total_staff": total, "active": active, "inactive": inactive,
            "deleted": deleted, "total_documents": docs, "pending": pending}

# ---------- Staff CRUD ----------
def _staff_doc_to_out(d: dict) -> dict:
    d.pop("_id", None)
    return d

@api.post("/staff")
async def create_staff(payload: StaffIn, user: dict = Depends(get_current_user)):
    now = datetime.now(timezone.utc).isoformat()
    sid = str(uuid.uuid4())
    doc = payload.model_dump()
    doc.update({"id": sid, "is_deleted": False, "created_at": now, "updated_at": now,
                "created_by": user["id"]})
    await db.staff.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.get("/staff")
async def list_staff(status: Optional[str] = Query(None), branch: Optional[str] = None,
                     deleted: bool = False, search: Optional[str] = None,
                     user: dict = Depends(get_current_user)):
    q: Dict[str, Any] = {"is_deleted": deleted}
    if status:
        q["status"] = status
    if branch:
        q["branch"] = branch
    if search:
        q["full_name"] = {"$regex": search, "$options": "i"}
    items = await db.staff.find(q, {"_id": 0}).sort("created_at", -1).to_list(2000)
    return items

@api.get("/staff/{sid}")
async def get_staff(sid: str, user: dict = Depends(get_current_user)):
    s = await db.staff.find_one({"id": sid}, {"_id": 0})
    if not s:
        raise HTTPException(404, "Staff not found")
    return s

@api.patch("/staff/{sid}")
async def update_staff(sid: str, payload: StaffIn, user: dict = Depends(get_current_user)):
    now = datetime.now(timezone.utc).isoformat()
    update = payload.model_dump()
    update["updated_at"] = now
    res = await db.staff.update_one({"id": sid}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(404, "Staff not found")
    s = await db.staff.find_one({"id": sid}, {"_id": 0})
    return s

@api.delete("/staff/{sid}")
async def soft_delete_staff(sid: str, user: dict = Depends(get_current_user)):
    res = await db.staff.update_one({"id": sid}, {"$set": {"is_deleted": True,
                                                           "deleted_at": datetime.now(timezone.utc).isoformat()}})
    if res.matched_count == 0:
        raise HTTPException(404, "Staff not found")
    return {"ok": True}

@api.post("/staff/{sid}/restore")
async def restore_staff(sid: str, user: dict = Depends(get_current_user)):
    res = await db.staff.update_one({"id": sid}, {"$set": {"is_deleted": False},
                                                  "$unset": {"deleted_at": ""}})
    if res.matched_count == 0:
        raise HTTPException(404, "Staff not found")
    return {"ok": True}

@api.delete("/staff/{sid}/permanent")
async def permanent_delete(sid: str, user: dict = Depends(admin_only)):
    await db.staff.delete_one({"id": sid})
    await db.files.update_many({"staff_id": sid}, {"$set": {"is_deleted": True}})
    return {"ok": True}

# ---------- File Upload ----------
@api.post("/staff/{sid}/upload")
async def upload_file(sid: str, doc_type: str = Form(...), file: UploadFile = File(...),
                      user: dict = Depends(get_current_user)):
    if doc_type not in {"aadhaar", "pan", "passbook", "marksheet", "photo"}:
        raise HTTPException(400, "Invalid doc_type")
    staff = await db.staff.find_one({"id": sid})
    if not staff:
        raise HTTPException(404, "Staff not found")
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
    rec = {
        "id": file_id,
        "staff_id": sid,
        "doc_type": doc_type,
        "storage_path": result["path"],
        "original_filename": file.filename,
        "content_type": file.content_type,
        "size": result.get("size", len(data)),
        "is_deleted": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.files.insert_one(rec)
    await db.staff.update_one({"id": sid}, {"$set": {f"documents.{doc_type}": file_id,
                                                     "updated_at": datetime.now(timezone.utc).isoformat()}})
    rec.pop("_id", None)
    return rec

@api.get("/files/{file_id}")
async def download_file(file_id: str, request: Request,
                        authorization: Optional[str] = Header(None),
                        auth: Optional[str] = Query(None)):
    # auth: cookie OR Bearer OR ?auth=
    token = request.cookies.get("access_token")
    if not token and authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
    if not token and auth:
        token = auth
    if not token:
        raise HTTPException(401, "Not authenticated")
    try:
        jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except Exception:
        raise HTTPException(401, "Invalid token")
    rec = await db.files.find_one({"id": file_id, "is_deleted": False}, {"_id": 0})
    if not rec:
        raise HTTPException(404, "File not found")
    data, ct = get_object(rec["storage_path"])
    return Response(content=data, media_type=rec.get("content_type") or ct)

# ---------- Backup ----------
@api.get("/backup/zip")
async def backup_zip(branch: Optional[str] = None, status: Optional[str] = None,
                     user: dict = Depends(get_current_user)):
    q: Dict[str, Any] = {"is_deleted": False}
    if branch:
        q["branch"] = branch
    if status:
        q["status"] = status
    staff_list = await db.staff.find(q, {"_id": 0}).to_list(5000)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        # CSV manifest
        import csv
        manifest = io.StringIO()
        w = csv.writer(manifest)
        w.writerow(["id", "full_name", "branch", "status", "phone", "email",
                    "joining_date", "class_assigned", "monthly_salary",
                    "aadhaar_no", "pan_no", "bank_name", "account_no", "ifsc_code"])
        for s in staff_list:
            w.writerow([s.get("id"), s.get("full_name"), s.get("branch"), s.get("status"),
                        s.get("phone"), s.get("email"), s.get("joining_date"),
                        s.get("class_assigned"), s.get("monthly_salary"),
                        s.get("aadhaar_no"), s.get("pan_no"), s.get("bank_name"),
                        s.get("account_no"), s.get("ifsc_code")])
        zf.writestr("staff_manifest.csv", manifest.getvalue())
        # Files per staff
        for s in staff_list:
            sid = s["id"]
            folder = f"{s.get('branch','Head')}/{s.get('status','active')}/{s.get('full_name','staff')}_{sid[:8]}"
            files = await db.files.find({"staff_id": sid, "is_deleted": False}, {"_id": 0}).to_list(50)
            for f in files:
                try:
                    data, _ct = get_object(f["storage_path"])
                    name = f"{f['doc_type']}_{f.get('original_filename','file')}"
                    zf.writestr(f"{folder}/{name}", data)
                except Exception as e:
                    logger.error(f"Skip file {f['id']}: {e}")
    buf.seek(0)
    fname = f"vault_backup_{datetime.now().strftime('%Y%m%d_%H%M%S')}.zip"
    return StreamingResponse(buf, media_type="application/zip",
                             headers={"Content-Disposition": f'attachment; filename="{fname}"'})

# ---------- User Control ----------
@api.get("/users")
async def list_users(_: dict = Depends(admin_only)):
    return await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(500)

@api.post("/users")
async def create_user(payload: UserCreate, _: dict = Depends(admin_only)):
    email = payload.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(400, "Email already exists")
    perms = (payload.permissions or UserPermissions()).model_dump()
    doc = {
        "id": str(uuid.uuid4()),
        "email": email,
        "name": payload.name,
        "role": payload.role,
        "password_hash": hash_password(payload.password),
        "permissions": perms,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    doc.pop("_id", None)
    doc.pop("password_hash", None)
    return doc

@api.patch("/users/{uid}")
async def update_user(uid: str, payload: UserUpdate, _: dict = Depends(admin_only)):
    update: Dict[str, Any] = {}
    if payload.name is not None:
        update["name"] = payload.name
    if payload.role is not None:
        update["role"] = payload.role
    if payload.permissions is not None:
        update["permissions"] = payload.permissions.model_dump()
    if payload.password:
        update["password_hash"] = hash_password(payload.password)
    if not update:
        raise HTTPException(400, "Nothing to update")
    res = await db.users.update_one({"id": uid}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(404, "User not found")
    u = await db.users.find_one({"id": uid}, {"_id": 0, "password_hash": 0})
    return u

@api.delete("/users/{uid}")
async def delete_user(uid: str, admin: dict = Depends(admin_only)):
    if admin["id"] == uid:
        raise HTTPException(400, "Cannot delete yourself")
    res = await db.users.delete_one({"id": uid})
    if res.deleted_count == 0:
        raise HTTPException(404, "User not found")
    return {"ok": True}

# ---------- Startup ----------
@app.on_event("startup")
async def on_start():
    await db.users.create_index("email", unique=True)
    await db.staff.create_index("id", unique=True)
    await db.files.create_index("id", unique=True)
    init_storage()
    # seed admin
    existing = await db.users.find_one({"email": ADMIN_EMAIL})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": ADMIN_EMAIL,
            "name": "Administrator",
            "role": "admin",
            "password_hash": hash_password(ADMIN_PASSWORD),
            "permissions": UserPermissions(can_manage_users=True).model_dump(),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info("Seeded admin user")
    elif not verify_password(ADMIN_PASSWORD, existing.get("password_hash", "")):
        await db.users.update_one({"email": ADMIN_EMAIL},
                                  {"$set": {"password_hash": hash_password(ADMIN_PASSWORD)}})
        logger.info("Updated admin password")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

# Mount router
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
