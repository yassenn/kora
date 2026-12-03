# Friends Feature Test Plan

## Prerequisites
- App installed on the connected Android device
- Backend running at localhost:8000
- Metro bundler running on port 8081
- ADB reverse ports active (8000 and 8081)
- Database populated with test accounts

## Test Accounts
| Username        | Email                 | Password   | User ID |
|-----------------|-----------------------|------------|---------|
| dummyuser       | dummy@example.com     | dummy123   | 10      |
| dummyuser1      | user1@example.com     | password123| 12      |
| dummyuser2      | user2@example.com     | password123| 13      |

## Preconfigured Database State
- `dummyuser` (10) is **friends** with `dummyuser1` (12) — status `accepted`
- `dummyuser2` (13) has sent a **pending** friend request to `dummyuser` (10)

---

## Manual Test Checklist

### Test 1: View Accepted Friends
1. Open the app on the device
2. Log in as **dummyuser** (dummy@example.com / dummy123)
3. Tap the **Profile** tab in the bottom navigation
4. Tap **👥 My Friends**
5. **Expected**: The Friends screen loads and shows `dummyuser1` in the "My Friends" section

### Test 2: View and Accept a Pending Request
1. On the Friends screen, look at the "Pending Requests" section
2. **Expected**: A pending request from `dummyuser2` is visible
3. Tap the **Accept** button next to `dummyuser2`
4. **Expected**: `dummyuser2` moves from "Pending Requests" to "My Friends"

### Test 3: Decline a Pending Request (alternate path)
*To run this, first reset the DB state or use a second device.*
1. Log in as **dummyuser**
2. Go to **Profile** → **My Friends**
3. In "Pending Requests", tap **Decline** on `dummyuser2`
4. **Expected**: The request disappears; `dummyuser2` never appears in "My Friends"

### Test 4: Send a Friend Request via Player Search
1. On the Friends screen, tap **"+ Find"** (top right)
2. The **Find Players** screen opens
3. Type **"dummyuser1"** in the search bar
4. Wait for results (search fires after 2 characters)
5. **Expected**: `dummyuser1` appears in the list
6. Tap the **"+ Add Friend"** button next to `dummyuser1`
7. **Expected**: Button changes to **"Friend ✓"** indicating the request was sent (or already friends)

### Test 5: Auto-refresh on Navigation
1. From the Friends screen, tap **"+ Find"**
2. Send a friend request to someone new
3. Press the system back button or navigate back to Friends
4. **Expected**: The Friends list automatically refreshes and shows updated state (via `useFocusEffect`)

### Test 6: Notifications Integration
1. Log in as the user who receives invitations (e.g. **dummyuser1**)
2. Go to **Profile** → **🔔 Notifications**
3. **Expected**: Match invitations and regular notifications appear in a single merged list
4. Any match invitation card should have **Accept** and **Decline** buttons

### Test 7: Logout Flow
1. Go to **Profile**
2. Scroll down and tap **Sign Out**
3. Confirm the logout in the Alert dialog
4. **Expected**: App returns to the Login screen smoothly (no grey screen)

---

## Backend API Automated Test

Run the automated backend test script from the project root:

```bash
cd /home/ubuntu/Documents/projects/kora
python3 test_friends_api.py
```

This script exercises:
- Authentication token retrieval
- GET /friends.php (accepted list)
- GET /friends.php?pending=true
- POST /friends.php (send request)
- PATCH /friends.php with action=decline
- PATCH /friends.php with action=accept
- Duplicate request blocking
- Player search endpoint

**All assertions must print `[PASS]`.**
