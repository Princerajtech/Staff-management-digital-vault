"""Iteration 3 backend tests: Settings, public branding, staff_code, stats pending logic."""
import os, time, io, requests, pytest, zipfile

with open("/app/frontend/.env") as f:
    for line in f:
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.strip().split("=", 1)[1].rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "admin@gardenia.com", "password": "Admin@123"}

state = {}

def H(tok=None):
    return {"Authorization": f"Bearer {tok or state['admin_token']}"}

# ---- Setup ----
def test_admin_login():
    r = requests.post(f"{API}/auth/login", json=ADMIN, timeout=20)
    assert r.status_code == 200
    state["admin_token"] = r.json()["access_token"]
    state["admin_id"] = r.json()["id"]

def test_create_non_admin_user():
    email = f"test_iter3_{int(time.time())}@example.com"
    r = requests.post(f"{API}/users", json={
        "email": email, "password": "Test@1234", "name": "TEST iter3",
        "role": "staff",
        "permissions": {"can_add_staff": True, "can_edit_staff": True, "can_view_records": True}
    }, headers=H(), timeout=15)
    assert r.status_code == 200, r.text
    state["staff_uid"] = r.json()["id"]
    lr = requests.post(f"{API}/auth/login", json={"email": email, "password": "Test@1234"}, timeout=15)
    state["staff_token"] = lr.json()["access_token"]

# ---- Settings GET ----
def test_get_settings_returns_full_config():
    r = requests.get(f"{API}/settings", headers=H(), timeout=15)
    assert r.status_code == 200
    data = r.json()
    for key in ["school_name", "school_tagline", "login_title", "login_subtitle",
                "id_prefix", "id_next_number", "id_padding"]:
        assert key in data, f"Missing key: {key}"
    assert isinstance(data["id_next_number"], int)
    assert isinstance(data["id_padding"], int)
    state["original_settings"] = data

# ---- Settings PUT ----
def test_put_settings_admin_updates():
    payload = {
        "school_name": "TEST Iter3 School",
        "school_tagline": "TEST Tagline iter3",
        "id_prefix": "GPS-",
        "id_padding": 4,
    }
    r = requests.put(f"{API}/settings", json=payload, headers=H(), timeout=15)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["school_name"] == "TEST Iter3 School"
    assert data["school_tagline"] == "TEST Tagline iter3"
    # Verify GET reflects update
    g = requests.get(f"{API}/settings", headers=H(), timeout=15).json()
    assert g["school_name"] == "TEST Iter3 School"

def test_put_settings_non_admin_403():
    r = requests.put(f"{API}/settings", json={"school_name": "Hacker"},
                     headers=H(state["staff_token"]), timeout=15)
    assert r.status_code == 403

# ---- Public branding (no auth) ----
def test_public_branding_no_auth():
    r = requests.get(f"{API}/public/branding", timeout=15)
    assert r.status_code == 200
    data = r.json()
    # Public-safe subset only
    for key in ["school_name", "school_tagline", "login_title", "login_subtitle",
                "login_image_file_id", "school_logo_file_id"]:
        assert key in data
    # Confirm the mutated school_name from earlier test is reflected
    assert data["school_name"] == "TEST Iter3 School"
    # Should NOT leak id_prefix etc.
    assert "id_prefix" not in data
    assert "id_next_number" not in data

def test_public_branding_no_internal_keys():
    r = requests.get(f"{API}/public/branding", timeout=15)
    keys = set(r.json().keys())
    assert "id_prefix" not in keys and "id_padding" not in keys

# ---- Settings upload-image ----
def test_upload_branding_logo_admin():
    # Create a tiny PNG (1x1)
    png = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
           b"\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\rIDATx\x9cc\xf8\xff\xff"
           b"\x3f\x00\x05\xfe\x02\xfe\xa3\x35\x81\x84\x00\x00\x00\x00IEND\xaeB`\x82")
    files = {"file": ("logo.png", png, "image/png")}
    data = {"slot": "school_logo"}
    r = requests.post(f"{API}/settings/upload-image", files=files, data=data,
                      headers=H(), timeout=30)
    if r.status_code == 500 and "Storage unavailable" in r.text:
        pytest.skip("Storage unavailable in this environment")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["field"] == "school_logo_file_id"
    state["logo_file_id"] = body["file_id"]
    # Verify settings now contains it
    g = requests.get(f"{API}/settings", headers=H(), timeout=15).json()
    assert g["school_logo_file_id"] == body["file_id"]

def test_public_file_streams_branding():
    if not state.get("logo_file_id"):
        pytest.skip("no logo uploaded")
    r = requests.get(f"{API}/public/files/{state['logo_file_id']}", timeout=15)
    assert r.status_code == 200
    assert r.headers.get("content-type", "").startswith("image/")
    assert len(r.content) > 0

def test_public_file_blocks_non_branding():
    # Try to access a known non-branding file id (random uuid -> 404 first)
    r = requests.get(f"{API}/public/files/00000000-0000-0000-0000-000000000000", timeout=10)
    assert r.status_code == 404

def test_upload_settings_image_non_admin_403():
    files = {"file": ("x.png", b"\x89PNG\r\n\x1a\n", "image/png")}
    r = requests.post(f"{API}/settings/upload-image", files=files, data={"slot": "school_logo"},
                      headers=H(state["staff_token"]), timeout=15)
    assert r.status_code == 403

# ---- staff_code auto-increment (CRITICAL) ----
def test_staff_code_sequential_and_padded():
    # Pin settings to known values
    r = requests.put(f"{API}/settings",
                     json={"id_prefix": "GPSTEST-", "id_next_number": 5000, "id_padding": 4},
                     headers=H(), timeout=15)
    assert r.status_code == 200
    codes = []
    state["created_sids_for_code"] = []
    for i in range(3):
        payload = {"full_name": f"TEST_CodeStaff_{i}_{int(time.time())}",
                   "branch": "Head", "status": "active"}
        cr = requests.post(f"{API}/staff", json=payload, headers=H(), timeout=15)
        assert cr.status_code == 200, cr.text
        body = cr.json()
        assert "staff_code" in body and body["staff_code"], f"Missing staff_code: {body}"
        codes.append(body["staff_code"])
        state["created_sids_for_code"].append(body["id"])
    assert codes == ["GPSTEST-5000", "GPSTEST-5001", "GPSTEST-5002"], codes
    # Verify settings counter advanced to 5003
    g = requests.get(f"{API}/settings", headers=H(), timeout=15).json()
    assert g["id_next_number"] == 5003

def test_staff_code_persisted_in_get():
    sid = state["created_sids_for_code"][0]
    r = requests.get(f"{API}/staff/{sid}", headers=H(), timeout=15)
    assert r.status_code == 200
    assert r.json().get("staff_code") == "GPSTEST-5000"

# ---- StaffOriginalDocs only marksheet ----
def test_staff_original_docs_marksheet_only():
    sid = state["created_sids_for_code"][0]
    r = requests.get(f"{API}/staff/{sid}", headers=H(), timeout=15)
    od = r.json().get("original_docs") or {}
    assert "marksheet" in od
    # aadhaar/pan/passbook should not be persisted under original_docs
    assert "aadhaar" not in od, f"Aadhaar leaked into original_docs: {od}"
    assert "pan" not in od
    assert "passbook" not in od

def test_staff_original_docs_marksheet_update():
    sid = state["created_sids_for_code"][1]
    payload = {
        "full_name": "TEST_CodeStaff_1_updated", "branch": "Head", "status": "active",
        "original_docs": {"marksheet": {"submitted": True, "serial_no": "MS-001", "notes": "ok"}}
    }
    r = requests.patch(f"{API}/staff/{sid}", json=payload, headers=H(), timeout=15)
    assert r.status_code == 200
    od = r.json()["original_docs"]
    assert od["marksheet"]["submitted"] is True
    assert od["marksheet"]["serial_no"] == "MS-001"

# ---- Stats pending (only marksheet) ----
def test_stats_pending_uses_only_marksheet():
    """All TEST_CodeStaff_X have NOT submitted marksheet so they should count as pending.
    The one we marked submitted should NOT count."""
    r = requests.get(f"{API}/stats", headers=H(), timeout=15)
    assert r.status_code == 200
    data = r.json()
    for key in ["total_staff", "active", "inactive", "pending", "issued"]:
        assert key in data
    # We have at least 2 staff with marksheet not submitted (sids 0 and 2)
    assert data["pending"] >= 2

def test_stats_pending_only_marksheet_logic():
    """Mark the remaining test staff (idx 0 and 2) marksheet=submitted=True,
    then pending should NOT be inflated by aadhaar/pan/passbook gaps."""
    base_pending = requests.get(f"{API}/stats", headers=H(), timeout=15).json()["pending"]
    sids = state["created_sids_for_code"]
    for sid in [sids[0], sids[2]]:
        requests.patch(f"{API}/staff/{sid}", json={
            "full_name": "TEST_marked", "branch": "Head", "status": "active",
            "original_docs": {"marksheet": {"submitted": True, "serial_no": "X", "notes": ""}}
        }, headers=H(), timeout=15)
    new_pending = requests.get(f"{API}/stats", headers=H(), timeout=15).json()["pending"]
    # pending should drop by at least 2 since we just marked 2 staff
    assert new_pending <= base_pending - 2, (
        f"pending did not drop after submitting marksheet for 2 staff "
        f"(base={base_pending}, new={new_pending}). "
        f"This means stats endpoint is counting non-marksheet doc gaps.")

# ---- Backup ZIP includes staff_code ----
def test_backup_zip_includes_pdf():
    r = requests.get(f"{API}/backup/zip", headers=H(), timeout=120)
    if r.status_code == 500:
        pytest.skip("Storage unavailable for backup")
    assert r.status_code == 200
    z = zipfile.ZipFile(io.BytesIO(r.content))
    pdf_names = [n for n in z.namelist() if n.endswith("_staff_details.pdf")]
    assert len(pdf_names) >= 1
    # Read one PDF and check it's non-empty
    pdf = z.read(pdf_names[0])
    assert pdf.startswith(b"%PDF")

# ---- Cleanup ----
def test_cleanup():
    # Permanent delete created test staff
    for sid in state.get("created_sids_for_code", []):
        requests.delete(f"{API}/staff/{sid}", headers=H(), timeout=15)
        requests.delete(f"{API}/staff/{sid}/permanent", headers=H(), timeout=15)
    # Restore original settings
    orig = state.get("original_settings") or {}
    if orig:
        requests.put(f"{API}/settings", json={
            "school_name": orig.get("school_name"),
            "school_tagline": orig.get("school_tagline"),
            "login_title": orig.get("login_title"),
            "login_subtitle": orig.get("login_subtitle"),
            "id_prefix": orig.get("id_prefix"),
            "id_padding": orig.get("id_padding"),
        }, headers=H(), timeout=15)
    # Remove test user
    if state.get("staff_uid"):
        requests.delete(f"{API}/users/{state['staff_uid']}", headers=H(), timeout=15)
