# API Reference

Base URL: `http://localhost:3000/api` (development)

All responses are JSON. Authenticated endpoints require a valid `token` cookie set by `POST /api/auth/login`. Frontend `fetch` calls must use `credentials: 'include'`.

Error responses always follow:
```json
{ "error": "Human-readable message" }
```

---

## Auth

### `POST /api/auth/login`
Public. Sets `token` cookie on success.

Request:
```json
{ "email": "admin@academy.test", "password": "password123" }
```

Response 200:
```json
{ "manager": { "id": 1, "email": "admin@academy.test", "full_name": "Admin" } }
```

Response 401: `{ "error": "Invalid credentials" }`

### `POST /api/auth/logout`
Clears `token` cookie. Always 200.

### `GET /api/auth/me`
Required. Returns the currently authenticated manager.

Response 200: `{ "manager": { ... } }`

### `POST /api/auth/forgot-password`
Public. Always returns 200 to avoid email enumeration.

Request: `{ "email": "admin@academy.test" }`
Response: `{ "ok": true }`

### `POST /api/auth/reset-password`
Public.

Request: `{ "token": "<plain-hex-from-email>", "password": "newpass" }`
Response 200: `{ "ok": true }`
Response 400: `{ "error": "Invalid or expired token" }`

### `GET /api/auth/managers`
Required. Lists manager (admin) accounts for the Settings team UI.
Response 200: `{ "managers": [ { "id": 1, "email": "...", "full_name": "...", "created_at": "..." } ] }`

### `POST /api/auth/managers`
Required. Creates a new manager account (only an existing manager can add others).

Request: `{ "email": "new@academy.test", "full_name": "New Admin", "password": "min8chars", "phone": "optional" }`
Response 201: `{ "manager": { "id": 2, "email": "...", "full_name": "..." } }`
Response 400: `{ "error": "Password must be at least 8 characters" }`
Response 409: `{ "error": "A manager with that email already exists" }`

> The very first manager can also be created from the command line:
> `npm run create-admin -- <email> "<Full Name>" [phone]` (prompts for a password).

---

## Students

### `POST /api/students/register`
Public — used by the student self-registration form.

Request:
```json
{
  "full_name": "Jane Doe",
  "email": "jane@example.com",
  "phone": "+1-555-0100",
  "instrument": "Piano",
  "date_of_birth": "2008-04-15",
  "guardian_name": "John Doe",
  "course_id": 1
}
```

Response 201: `{ "student": { "id": 7, ... } }`

### `GET /api/students`
Required. Optional query: `?q=<search>&status=active&limit=50&offset=0`.
Response: `{ "students": [ ... ], "total": <int> }`

### `GET /api/students/:id`
Required. Returns the student with their enrollments + invoices.

### `PATCH /api/students/:id`
Required. Body accepts any of: `full_name, email, phone, instrument, status`.

---

## Courses

### `GET /api/courses`
Required. Response: `{ "courses": [ ... ] }`

### `POST /api/courses`
Required.
```json
{
  "name": "Beginner Piano",
  "level": "Beginner",
  "instructor": "Ms. Smith",
  "schedule_day": "Monday,Wednesday",
  "schedule_time": "16:00",
  "capacity": 20
}
```

`schedule_day` accepts a comma-separated list of weekday names (`Monday`–`Sunday`). Any
other value is rejected with `400 { "error": "Invalid schedule day(s): ..." }`.

### `PATCH /api/courses/:id`
Required. Partial update. `schedule_day` is validated the same way as on create.

### `DELETE /api/courses/:id`
Required.

---

## Invoices

### `GET /api/invoices`
Required. Optional `?status=pending|paid|overdue&student_id=<id>`.
Response: `{ "invoices": [ ... ], "totals": { "outstanding_cents": 12300, "paid_cents": 45000 } }`

### `POST /api/invoices`
Required.
```json
{ "student_id": 3, "amount_cents": 15000, "due_date": "2026-06-15" }
```
The server generates `invoice_number` automatically.

### `PATCH /api/invoices/:id`
Required. Body: `{ "status": "paid" }` (sets `paid_at = NOW()`) or other partial updates.

---

## Notifications

### `GET /api/notifications`
Required. Optional `?filter=all|unread|important|system`.
Response: `{ "notifications": [ ... ], "unread_count": 3 }`

### `PATCH /api/notifications/:id/read`
Required. Marks notification as read.

---

## Settings

### `GET /api/settings`
Required. Returns the singleton academy settings row + the current manager profile.
Response: `{ "academy": { ... }, "manager": { ... } }`

### `PATCH /api/settings`
Required. Body may include any of:
```json
{
  "academy": { "name": "...", "support_email": "...", "support_phone": "...", "primary_color": "..." },
  "manager": { "full_name": "...", "phone": "...", "password": "..." }
}
```
Manager password change requires `current_password` in the same `manager` object.
