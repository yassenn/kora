#!/usr/bin/env python3
"""
Backend API test script for the Friends feature.
Tests all friend-related endpoints against the local PHP dev server.
Usage: python3 test_friends_api.py
"""

import json
import sys
import urllib.request
import urllib.error

BASE_URL = "http://localhost:8000/api/v1"

def make_request(endpoint, method="GET", data=None, headers=None):
    url = f"{BASE_URL}{endpoint}"
    req = urllib.request.Request(url, method=method)
    if headers:
        for k, v in headers.items():
            req.add_header(k, v)
    if data:
        req.add_header("Content-Type", "application/json")
        req.data = json.dumps(data).encode("utf-8")
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode("utf-8"))

def login(email, password):
    res = make_request("/users.php", "POST", {"type": "login", "email": email, "password": password})
    if res.get("success") and res.get("data", {}).get("token"):
        return res["data"]["token"]
    raise Exception(f"Login failed: {res}")

def test_case(name, condition):
    status = "PASS" if condition else "FAIL"
    print(f"  [{status}] {name}")
    return condition

def main():
    print("=" * 50)
    print("FRIENDS FEATURE BACKEND API TEST SUITE")
    print("=" * 50)

    # Login tokens
    print("\n[1] Authenticating test users...")
    try:
        token_dummyuser = login("dummy@example.com", "dummy123")       # id=10
        token_dummyuser1 = login("user1@example.com", "password123")   # id=12
        token_dummyuser2 = login("user2@example.com", "password123")     # id=13
        print("   Tokens obtained for dummyuser, dummyuser1, dummyuser2")
    except Exception as e:
        print(f"   FAILED to authenticate: {e}")
        sys.exit(1)

    all_passed = True

    # ---- GET friends list for dummyuser ----
    print("\n[2] GET /friends.php (accepted friends)")
    res = make_request("/friends.php", headers={"Authorization": f"Bearer {token_dummyuser}"})
    friends = res.get("data", [])
    all_passed &= test_case("Response is success", res.get("success") is True)
    all_passed &= test_case("Returns accepted friend dummyuser1", any(f.get("id") == 12 for f in friends))
    all_passed &= test_case("Does not return pending request in accepted list", not any(f.get("id") == 13 for f in friends))

    # ---- GET pending requests for dummyuser ----
    print("\n[3] GET /friends.php?pending=true")
    res = make_request("/friends.php?pending=true", headers={"Authorization": f"Bearer {token_dummyuser}"})
    pending = res.get("data", [])
    all_passed &= test_case("Response is success", res.get("success") is True)
    all_passed &= test_case("Returns pending request from dummyuser2 (id=13)", any(p.get("id") == 13 for p in pending))

    # ---- Send friend request (dummyuser -> admin id=1) ----
    print("\n[4] POST /friends.php (send request)")
    res = make_request("/friends.php", "POST", {"friend_id": 1}, headers={"Authorization": f"Bearer {token_dummyuser}"})
    all_passed &= test_case("Request succeeds or already exists", res.get("success") is True)

    # ---- Decline the pending request from dummyuser2 ----
    print("\n[5] PATCH /friends.php?action=decline")
    res = make_request("/friends.php", "PATCH", {"friend_id": 13, "action": "decline"}, headers={"Authorization": f"Bearer {token_dummyuser}"})
    all_passed &= test_case("Decline succeeds", res.get("success") is True)

    # Verify it is gone
    res = make_request("/friends.php?pending=true", headers={"Authorization": f"Bearer {token_dummyuser}"})
    pending = res.get("data", [])
    all_passed &= test_case("Pending list no longer contains dummyuser2", not any(p.get("id") == 13 for p in pending))

    # ---- dummyuser2 sends a fresh request to dummyuser1 (id=12) ----
    print("\n[6] PATCH /friends.php?action=accept")
    # First send request from dummyuser2 -> dummyuser1
    res = make_request("/friends.php", "POST", {"friend_id": 12}, headers={"Authorization": f"Bearer {token_dummyuser2}"})
    # Then dummyuser1 accepts it
    res = make_request("/friends.php", "PATCH", {"friend_id": 13, "action": "accept"}, headers={"Authorization": f"Bearer {token_dummyuser1}"})
    all_passed &= test_case("Accept succeeds", res.get("success") is True)

    # Verify both see each other as friends
    res = make_request("/friends.php", headers={"Authorization": f"Bearer {token_dummyuser1}"})
    friends = res.get("data", [])
    all_passed &= test_case("dummyuser1 now sees dummyuser2 as friend", any(f.get("id") == 13 for f in friends))

    res = make_request("/friends.php", headers={"Authorization": f"Bearer {token_dummyuser2}"})
    friends = res.get("data", [])
    all_passed &= test_case("dummyuser2 now sees dummyuser1 as friend", any(f.get("id") == 12 for f in friends))

    # ---- Duplicate request protection ----
    print("\n[7] POST /friends.php (duplicate request blocked)")
    res = make_request("/friends.php", "POST", {"friend_id": 12}, headers={"Authorization": f"Bearer {token_dummyuser2}"})
    msg = res.get("message", "").lower()
    all_passed &= test_case("Duplicate blocked with appropriate error", res.get("success") is False and ("already" in msg or "exists" in msg or "pending" in msg))

    # ---- Search for players ----
    print("\n[8] GET /users.php?search=dummy")
    res = make_request("/users.php?search=dummy", headers={"Authorization": f"Bearer {token_dummyuser}"})
    users = res.get("data", [])
    all_passed &= test_case("Search returns results", len(users) > 0)
    all_passed &= test_case("Search results include dummyuser1", any(u.get("id") == 12 for u in users))

    # ---- Summary ----
    print("\n" + "=" * 50)
    if all_passed:
        print("ALL TESTS PASSED")
        sys.exit(0)
    else:
        print("SOME TESTS FAILED")
        sys.exit(1)

if __name__ == "__main__":
    main()
