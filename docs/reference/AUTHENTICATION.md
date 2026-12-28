# CivicRoads staff authentication

Citizens use /, /report and /track anonymously. The two staff login pages are /admin/login and /officer/login. No registration or field engineer login exists. The admin and officer tables remain separate. The database determines access on every protected request.

## First administrator

1. Verify the intended database in the ignored environment file. Run the versioned migrations and generate Prisma Client. The root command reads backend/.env before root .env and process variables take priority.
2. In a trusted interactive terminal at the repository root run `npm run provision-admin`.
3. Enter the real administrator's name, email and phone with country code. Supply a unique passphrase of 15 to 128 characters twice at the masked prompts. Password manager paste is supported. No credential should appear in a command argument or chat.
4. Sign in at /admin/login. Open the profile to verify the email and last login. The command locks the staff tables for its final check. A second invocation stops if any administrator already exists. Use recovery for an existing account.

The setup command needs a database role with the required table access. The old development seed no longer creates staff. No administrator was created on shared Supabase during development.

## Officers

Use an authenticated administrator session and the [officer management endpoints](API_DOCUMENTATION.md). Each officer needs a unique employee ID, normalized email, designation, phone, full name, active municipality and optionally an active ward of that municipality. No polygon is required to provision a staff account. Obtain IDs from authorized records. Do not create fictional jurisdictions on the shared system.

Prefer email invitation by omitting password with SMTP configured. An unknown random initial secret is hashed. The response indicates whether delivery succeeded. If it failed, retry the administrator reset operation after fixing mail. Where SMTP is unavailable a strong initial password may be supplied using the protected API over HTTPS. Transfer it privately and change it on first use. No automatic first-login change is enforced.

ACTIVE permits login. INACTIVE and SUSPENDED deny login. Status and jurisdiction changes invalidate existing sessions and outstanding recovery links. AVAILABLE, ON_LEAVE and UNAVAILABLE independently determine assignment eligibility. Leave alone does not prevent signing in. An officer sees assigned complaints only within current municipality and ward scope. An administrator can review all complaints through the protected review API. Dashboard sample data remains pending portal integration.

## Browser sessions

A successful login returns the profile and a signed HS256 access JWT. Axios keeps it in memory and attaches it only to staff API paths. A refresh cookie is HttpOnly, SameSite Strict, restricted to /api/auth/refresh and Secure in production. The browser and API must be on the same site. Use localhost consistently during development. The cookie is opaque and only its digest is persisted.

On a protected page reload the provider waits for rotation before rendering a layout. The browser coordinates refresh attempts with a shared promise and Web Locks where supported. A 401 on an authenticated call triggers one renewal attempt. A spent refresh credential revokes the session, including its newest token. Other devices retain their sessions until logout-all, account changes or password changes. The session has an absolute expiry. The server checks current status, role, session and officer scope on every protected request. The client checks the profile on focus and every minute while the portal is open.

## Recovery and environment

Use Forgot password on either login page. The response is generic. A matching active account receives a single-use link valid for 15 minutes. The link carries a random value in its fragment. It is sent only in the reset request body. A new request invalidates prior links. A successful reset or password change revokes all sessions and redirects to login.

| Variable | Configuration |
| --- | --- |
| JWT_SECRET | Server-only, independently generated random key of at least 32 bytes. Keep out of Vite and source control. |
| ACCESS_TOKEN_SECONDS | Default 900, allowed 30 through 3600. |
| REFRESH_SESSION_DAYS | Default 7, allowed 1 through 30. |
| FRONTEND_URL | Exact frontend origin, default http://localhost:5173. Used for recovery links. |
| FRONTEND_ORIGINS | Optional comma-separated additional trusted origins, without trailing slash. |
| COOKIE_SECURE | Set true for HTTPS. NODE_ENV=production forces secure cookies and HTTPS origins. |
| SMTP_HOST, SMTP_PORT | SMTP host and port. Default 587 with STARTTLS. Port 465 uses implicit TLS. Only local non-production capture allows unencrypted transport. |
| SMTP_USER, SMTP_PASS, EMAIL_FROM | Provider login, secret and approved sender. Credentials may be omitted for local capture. |
| VITE_API_URL | Public API base, default http://localhost:3000/api. |

The existing PostgreSQL, AI and image storage settings are unchanged. SMTP delivery runs in process. Configure and test a real provider before staff onboarding. See [security](../SECURITY.md) and [verification](../testing/TESTING_REPORT.md).

## Local academic verification, 27 December 2026

The isolated demo uses a separate JWT key, cookie name and session database. The successful login path locks the account, rechecks password hash and role eligibility and commits login metadata, refresh digest, session and audit in one statement. See [local credential rotation](../testing/DEMO_SETUP.md). Mail delivery is disabled for academic identities.
