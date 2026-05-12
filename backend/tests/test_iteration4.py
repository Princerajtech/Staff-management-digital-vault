"""Iteration 4 backend tests — verifies that PATCH /api/staff with marksheet.submitted
correctly decrements /api/stats pending count (the iter3 bug fix is still working).
Also smoke-tests that no new endpoints regressed."""
import os
import pytest
import requests
from pathlib import Path

def _load_base():
    v = os.environ.get("REACT_APP_BACKEND_URL")
    if v:
        return v.rstrip("/")
    env_path = Path("/app/frontend/.env")
    if env_path.exists():
        for line in env_path.read_text().splitlines():
            if line.startswith("REACT_APP_BACKEND_URL="):
                return line.split("=", 1)[1].strip().rstrip("/")
    raise RuntimeError("REACT_APP_BACKEND_URL not set")

BASE = _load_base()
ADMIN = {"email": "admin@gardenia.com", "password": "Admin@123"}


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{BASE}/api/auth/login", json=ADMIN)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def H(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def created_ids():
    return []


def test_admin_can_login(admin_token):
    assert admin_token


def test_pending_decrements_when_marksheet_submitted(H, created_ids):
    # capture baseline
    r = requests.get(f"{BASE}/api/stats", headers=H)
    assert r.status_code == 200
    base = r.json()["pending"]

    # create 2 fresh staff (marksheet.submitted defaults to False/missing)
    for i in range(2):
        body = {
            "full_name": f"TEST_iter4 P{i}",
            "branch": "Head",
            "class_assigned": "X",
            "phone": "9999999999",
            "is_active": True,
        }
        r = requests.post(f"{BASE}/api/staff", headers=H, json=body)
        assert r.status_code in (200, 201), r.text
        created_ids.append(r.json()["id"])

    r = requests.get(f"{BASE}/api/stats", headers=H)
    after_create = r.json()["pending"]
    assert after_create == base + 2, f"expected +2 pending, base={base} after={after_create}"

    # mark both as submitted via PATCH (server requires full body)
    for sid in created_ids:
        cur = requests.get(f"{BASE}/api/staff/{sid}", headers=H).json()
        payload = {**cur, "original_docs": {"marksheet": {"submitted": True, "serial_no": "S/1", "notes": "ok"}}}
        r = requests.patch(f"{BASE}/api/staff/{sid}", headers=H, json=payload)
        assert r.status_code == 200, r.text
        # verify persistence on GET
        g = requests.get(f"{BASE}/api/staff/{sid}", headers=H).json()
        assert g["original_docs"]["marksheet"]["submitted"] is True
        assert g["original_docs"]["marksheet"]["serial_no"] == "S/1"

    r = requests.get(f"{BASE}/api/stats", headers=H)
    after_mark = r.json()["pending"]
    assert after_mark == base, f"pending should be back to base={base}, got {after_mark}"


def test_public_branding_endpoint_unauth():
    r = requests.get(f"{BASE}/api/public/branding")
    assert r.status_code == 200
    d = r.json()
    # must include school_name + school_tagline (used by sidebar) but no admin-only keys
    assert "school_name" in d
    assert "id_prefix" not in d
    assert "id_padding" not in d


def test_staff_list_returns_original_docs_field(H):
    r = requests.get(f"{BASE}/api/staff", headers=H)
    assert r.status_code == 200
    assert isinstance(r.json(), list)
    # original_docs key should be present on every staff (even if marksheet missing)
    for s in r.json()[:5]:
        assert "original_docs" in s


def test_cleanup(H, created_ids):
    for sid in created_ids:
        requests.delete(f"{BASE}/api/staff/{sid}", headers=H)
        requests.delete(f"{BASE}/api/staff/{sid}?permanent=true", headers=H)
