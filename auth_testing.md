# Auth-Gated App Testing Playbook

## Step 1: Create Test User & Session
```
mongosh --eval "
use('test_database');
var userId = 'test-user-' + Date.now();
var sessionToken = 'test_session_' + Date.now();
db.users.insertOne({
  user_id: userId,
  email: 'test.user.' + Date.now() + '@example.com',
  name: 'Test User',
  picture: 'https://via.placeholder.com/150',
  created_at: new Date(),
  auth_provider: 'google'
});
db.user_sessions.insertOne({
  user_id: userId,
  session_token: sessionToken,
  expires_at: new Date(Date.now() + 7*24*60*60*1000),
  created_at: new Date()
});
print('Session token: ' + sessionToken);
print('User ID: ' + userId);
"
```

## Step 2: Backend API
```
curl -X GET "$BACKEND_URL/api/auth/me" -H "Authorization: Bearer $SESSION_TOKEN"
```

## Step 3: Browser Cookie
```python
await page.context.add_cookies([{
    "name": "session_token", "value": SESSION_TOKEN,
    "domain": DOMAIN, "path": "/", "httpOnly": True,
    "secure": True, "sameSite": "None"
}])
```

## Checklist
- user_id is custom UUID, all queries use {"_id": 0} projection
- Session user_id matches user's user_id
- /api/auth/me returns user data with valid cookie/bearer
