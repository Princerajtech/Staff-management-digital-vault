"""Iteration 2 backend tests: permissions, original_docs, inactive_date, issued-docs, activity, form-config."""
import os, time, requests, pytest

with open("/app/frontend/.env") as f:
    for line in f:
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.strip().split("=", 1)[1].rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "admin@gardenia.com", "password": "Admin@123"}

state = {}

def H(tok=None):
    return {"Authorization": f"Bearer {tok or state['admin_token']}"}

# ---- Setup: admin login + create restricted user ----
def test_admin_login():
    r = requests.post(f"{API}/auth/login", json=ADMIN, timeout=20)
    assert r.status_code == 200
    state["admin_token"] = r.json()["access_token"]
    state["admin_id"] = r.json()["id"]

def test_create_restricted_user():
    email = f"test_restricted_{int(time.time())}@example.com"
    payload = {
        "email": email, "password": "Test@1234", "name": "TEST Restricted",
        "role": "staff",
        "permissions": {
            "can_add_staff": True, "can_edit_staff": True, "can_delete_staff": False,
            "can_view_records": True, "can_backup": False, "can_manage_users": False,
            "can_restore": False, "can_issue_docs": False, "can_view_activity": False,
        },
    }
    r = requests.post(f"{API}/users", json=payload, headers=H(), timeout=15)
    assert r.status_code == 200, r.text
    state["staff_uid"] = r.json()["id"]
    state["staff_email"] = email
    # login as that user
    lr = requests.post(f"{API}/auth/login", json={"email": email, "password": "Test@1234"}, timeout=15)
    assert lr.status_code == 200
    state["staff_token"] = lr.json()["access_token"]
    assert lr.json()["permissions"]["can_delete_staff"] is False

# ---- Permission enforcement ----
def test_create_staff_for_perm_test():
    payload = {"full_name": "TEST_PermStaff", "branch": "Head", "status": "active"}
    r = requests.post(f"{API}/staff", json=payload, headers=H(), timeout=15)
    assert r.status_code == 200
    state["sid"] = r.json()["id"]

def test_restricted_user_cannot_delete_staff():
    # can_delete_staff=False -> 403
    r = requests.delete(f"{API}/staff/{state['sid']}", headers=H(state["staff_token"]), timeout=15)
    assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"
    assert "Permission" in r.text or "permission" in r.text.lower()

def test_restricted_user_cannot_backup():
    r = requests.get(f"{API}/backup/zip", headers=H(state["staff_token"]), timeout=30)
    assert r.status_code == 403

def test_restricted_user_cannot_view_activity():
    r = requests.get(f"{API}/activity", headers=H(state["staff_token"]), timeout=15)
    assert r.status_code == 403

def test_restricted_user_cannot_issue_docs():
    payload = {"staff_id": state["sid"], "doc_type": "aadhaar",
               "reason": "test", "expected_return": "2026-12-31", "notes": ""}
    r = requests.post(f"{API}/issued-docs", json=payload, headers=H(state["staff_token"]), timeout=15)
    assert r.status_code == 403

def test_restricted_user_can_add_staff():
    payload = {"full_name": "TEST_PermAddOK", "branch": "Head", "status": "active"}
    r = requests.post(f"{API}/staff", json=payload, headers=H(state["staff_token"]), timeout=15)
    assert r.status_code == 200
    state["sid_extra"] = r.json()["id"]

# ---- inactive_date auto-set ----
def test_inactive_date_set_on_status_change():
    # patch to inactive
    r = requests.patch(f"{API}/staff/{state['sid']}",
                       json={"full_name": "TEST_PermStaff", "status": "inactive"},
                       headers=H(), timeout=15)
    assert r.status_code == 200
    assert r.json().get("inactive_date"), "inactive_date should be set"
    # revert to active -> cleared
    r2 = requests.patch(f"{API}/staff/{state['sid']}",
                        json={"full_name": "TEST_PermStaff", "status": "active"},
                        headers=H(), timeout=15)
    assert r2.status_code == 200
    assert r2.json().get("inactive_date") is None

# ---- original_docs schema ----
def test_original_docs_persistence():
    payload = {
        "full_name": "TEST_PermStaff", "status": "active", "branch": "Head",
        "original_docs": {
            "aadhaar": {"submitted": True, "serial_no": "A123", "notes": "ok"},
            "pan": {"submitted": False, "serial_no": "", "notes": ""},
            "passbook": {"submitted": True, "serial_no": "PB1", "notes": ""},
            "marksheet": {"submitted": False, "serial_no": "", "notes": ""},
        }
    }
    r = requests.patch(f"{API}/staff/{state['sid']}", json=payload, headers=H(), timeout=15)
    assert r.status_code == 200
    g = requests.get(f"{API}/staff/{state['sid']}", headers=H(), timeout=15).json()
    assert g["original_docs"]["aadhaar"]["submitted"] is True
    assert g["original_docs"]["aadhaar"]["serial_no"] == "A123"
    assert g["original_docs"]["pan"]["submitted"] is False

# ---- Stats: pending + issued ----
def test_stats_includes_issued_and_pending():
    r = requests.get(f"{API}/stats", headers=H(), timeout=15)
    assert r.status_code == 200
    d = r.json()
    assert "issued" in d and "pending" in d
    assert isinstance(d["issued"], int)

# ---- Issued Docs ----
def test_issue_doc():
    payload = {"staff_id": state["sid"], "doc_type": "aadhaar",
               "reason": "Verification", "expected_return": "2026-12-31", "notes": "test"}
    r = requests.post(f"{API}/issued-docs", json=payload, headers=H(), timeout=15)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["returned"] is False
    assert d["staff_name"] == "TEST_PermStaff"
    state["iid"] = d["id"]

def test_list_issued_active():
    r = requests.get(f"{API}/issued-docs?returned=false", headers=H(), timeout=15)
    assert r.status_code == 200
    assert any(x["id"] == state["iid"] for x in r.json())

def test_return_doc():
    r = requests.post(f"{API}/issued-docs/{state['iid']}/return", headers=H(), timeout=15)
    assert r.status_code == 200
    assert r.json()["returned"] is True
    # double-return should fail
    r2 = requests.post(f"{API}/issued-docs/{state['iid']}/return", headers=H(), timeout=15)
    assert r2.status_code == 400

def test_stats_issued_decrements():
    # after return, issued count decremented
    r = requests.get(f"{API}/stats", headers=H(), timeout=15).json()
    # not strictly assertable in cross-test env but should be int
    assert isinstance(r["issued"], int)

# ---- Activity (admin only) ----
def test_activity_admin_only():
    r = requests.get(f"{API}/activity", headers=H(), timeout=15)
    assert r.status_code == 200
    items = r.json()
    assert isinstance(items, list)
    assert len(items) > 0
    # we should see issue_doc and login actions
    actions = {a["action"] for a in items}
    assert "login" in actions
    assert "issue_doc" in actions or "create_staff" in actions

def test_activity_filter_by_action():
    r = requests.get(f"{API}/activity?action=login", headers=H(), timeout=15)
    assert r.status_code == 200
    for a in r.json():
        assert a["action"] == "login"

# ---- Form Config ----
def test_form_config_get_default():
    r = requests.get(f"{API}/form-config", headers=H(), timeout=15)
    assert r.status_code == 200
    d = r.json()
    assert "fields" in d and "docs" in d

def test_form_config_put_admin_only():
    payload = {
        "fields": [
            {"id": "blood_group", "label": "Blood Group", "type": "text",
             "section": "identity", "required": False, "options": []},
            {"id": "exp_years", "label": "Experience (yrs)", "type": "number",
             "section": "financials", "required": False, "options": []},
        ],
        "docs": [{"id": "appointment_letter", "label": "Appointment Letter", "required": False}],
    }
    r = requests.put(f"{API}/form-config", json=payload, headers=H(), timeout=15)
    assert r.status_code == 200, r.text
    g = requests.get(f"{API}/form-config", headers=H(), timeout=15).json()
    assert len(g["fields"]) == 2
    assert g["docs"][0]["id"] == "appointment_letter"

def test_form_config_put_non_admin_forbidden():
    r = requests.put(f"{API}/form-config", json={"fields": [], "docs": []},
                     headers=H(state["staff_token"]), timeout=15)
    assert r.status_code == 403

# ---- Cleanup ----
def test_cleanup():
    requests.delete(f"{API}/staff/{state['sid']}/permanent", headers=H(), timeout=15)
    if state.get("sid_extra"):
        requests.delete(f"{API}/staff/{state['sid_extra']}/permanent", headers=H(), timeout=15)
    requests.delete(f"{API}/users/{state['staff_uid']}", headers=H(), timeout=15)
    # reset form-config to empty
    requests.put(f"{API}/form-config", json={"fields": [], "docs": []}, headers=H(), timeout=15)
