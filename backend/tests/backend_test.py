import os
import io
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    # fallback to frontend env file
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.strip().split("=", 1)[1]
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"

ADMIN = {"email": "admin@gardenia.com", "password": "Admin@123"}

session = requests.Session()
state = {}


def auth_headers():
    return {"Authorization": f"Bearer {state['token']}"}


# --- Auth ---
def test_login_admin():
    r = session.post(f"{API}/auth/login", json=ADMIN, timeout=30)
    assert r.status_code == 200, r.text
    d = r.json()
    assert "access_token" in d and d["email"] == ADMIN["email"]
    assert d["role"] == "admin"
    state["token"] = d["access_token"]
    state["admin_id"] = d["id"]


def test_login_invalid():
    r = requests.post(f"{API}/auth/login", json={"email": "admin@gardenia.com", "password": "wrong"}, timeout=15)
    assert r.status_code == 401


def test_me():
    r = requests.get(f"{API}/auth/me", headers=auth_headers(), timeout=15)
    assert r.status_code == 200
    assert r.json()["email"] == ADMIN["email"]


def test_me_unauth():
    r = requests.get(f"{API}/auth/me", timeout=15)
    assert r.status_code == 401


# --- Stats ---
def test_stats():
    r = requests.get(f"{API}/stats", headers=auth_headers(), timeout=15)
    assert r.status_code == 200
    d = r.json()
    for k in ("total_staff", "active", "inactive", "total_documents", "pending"):
        assert k in d


# --- Staff CRUD ---
def test_create_staff():
    payload = {"full_name": "TEST_Ravi Kumar", "phone": "9999999999",
               "branch": "Head", "status": "active", "monthly_salary": 25000}
    r = requests.post(f"{API}/staff", json=payload, headers=auth_headers(), timeout=15)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["full_name"] == "TEST_Ravi Kumar"
    assert d["is_deleted"] is False
    state["sid"] = d["id"]


def test_list_staff_active():
    r = requests.get(f"{API}/staff?status=active", headers=auth_headers(), timeout=15)
    assert r.status_code == 200
    items = r.json()
    assert any(s["id"] == state["sid"] for s in items)


def test_get_staff():
    r = requests.get(f"{API}/staff/{state['sid']}", headers=auth_headers(), timeout=15)
    assert r.status_code == 200
    assert r.json()["full_name"] == "TEST_Ravi Kumar"


def test_patch_staff():
    payload = {"full_name": "TEST_Ravi Kumar Updated", "branch": "New", "status": "inactive"}
    r = requests.patch(f"{API}/staff/{state['sid']}", json=payload, headers=auth_headers(), timeout=15)
    assert r.status_code == 200
    assert r.json()["full_name"] == "TEST_Ravi Kumar Updated"
    g = requests.get(f"{API}/staff/{state['sid']}", headers=auth_headers(), timeout=15)
    assert g.json()["branch"] == "New"
    assert g.json()["status"] == "inactive"


# --- Upload ---
def _tiny_pdf():
    return (b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n")


def test_upload_aadhaar():
    files = {"file": ("aadhaar.pdf", _tiny_pdf(), "application/pdf")}
    data = {"doc_type": "aadhaar"}
    r = requests.post(f"{API}/staff/{state['sid']}/upload", data=data, files=files,
                      headers=auth_headers(), timeout=60)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["doc_type"] == "aadhaar"
    state["file_id"] = d["id"]
    # verify staff.documents.aadhaar set
    g = requests.get(f"{API}/staff/{state['sid']}", headers=auth_headers(), timeout=15)
    assert g.json()["documents"]["aadhaar"] == d["id"]


def test_upload_invalid_doc_type():
    files = {"file": ("x.pdf", _tiny_pdf(), "application/pdf")}
    r = requests.post(f"{API}/staff/{state['sid']}/upload",
                      data={"doc_type": "bogus"}, files=files,
                      headers=auth_headers(), timeout=15)
    assert r.status_code == 400


def test_download_file_query_auth():
    fid = state.get("file_id")
    if not fid:
        pytest.skip("no upload")
    r = requests.get(f"{API}/files/{fid}?auth={state['token']}", timeout=30)
    assert r.status_code == 200
    assert r.content.startswith(b"%PDF")


def test_download_file_unauth():
    fid = state.get("file_id")
    if not fid:
        pytest.skip("no upload")
    r = requests.get(f"{API}/files/{fid}", timeout=15)
    assert r.status_code == 401


# --- Soft delete + restore ---
def test_soft_delete_and_restore():
    r = requests.delete(f"{API}/staff/{state['sid']}", headers=auth_headers(), timeout=15)
    assert r.status_code == 200
    r = requests.get(f"{API}/staff?deleted=true", headers=auth_headers(), timeout=15)
    assert any(s["id"] == state["sid"] for s in r.json())
    r = requests.post(f"{API}/staff/{state['sid']}/restore", headers=auth_headers(), timeout=15)
    assert r.status_code == 200
    r = requests.get(f"{API}/staff/{state['sid']}", headers=auth_headers(), timeout=15)
    assert r.json()["is_deleted"] is False


# --- Backup ---
def test_backup_zip():
    r = requests.get(f"{API}/backup/zip", headers=auth_headers(), timeout=120)
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/zip")
    assert r.content[:2] == b"PK"


# --- Users ---
def test_create_user():
    payload = {"email": f"test_user_{int(time.time())}@example.com",
               "password": "Test@1234", "name": "TEST User", "role": "staff",
               "permissions": {"can_add_staff": True, "can_edit_staff": False,
                               "can_delete_staff": False, "can_view_records": True,
                               "can_backup": False, "can_manage_users": False,
                               "can_restore": False}}
    r = requests.post(f"{API}/users", json=payload, headers=auth_headers(), timeout=15)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["email"] == payload["email"]
    state["uid"] = d["id"]


def test_patch_user():
    r = requests.patch(f"{API}/users/{state['uid']}",
                       json={"name": "TEST Renamed"},
                       headers=auth_headers(), timeout=15)
    assert r.status_code == 200
    assert r.json()["name"] == "TEST Renamed"


def test_cannot_delete_self():
    r = requests.delete(f"{API}/users/{state['admin_id']}", headers=auth_headers(), timeout=15)
    assert r.status_code == 400


def test_delete_user():
    r = requests.delete(f"{API}/users/{state['uid']}", headers=auth_headers(), timeout=15)
    assert r.status_code == 200


def test_cleanup_staff():
    # permanent delete the test staff
    r = requests.delete(f"{API}/staff/{state['sid']}/permanent", headers=auth_headers(), timeout=15)
    assert r.status_code == 200
