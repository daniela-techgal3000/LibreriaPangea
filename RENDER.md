# Librería Pangea on Render

Connect the private GitHub repo on `main`. Leave Root Directory empty on both services so the shared root modules are available. Use `NODE_VERSION=24.x` on both. Use the assigned public HTTPS hostnames below, without trailing slashes. Configure both URLs before opening the site to users.

## Node web service (Free)

- Build with `cd backend && npm ci --include=dev && npx prisma generate`
- Start with `cd backend && npx prisma migrate deploy && node src/server.js`
- Set Health Check Path to `/healthz`. Leave PORT to Render.
- Keep `NODE_ENV=production`, `JWT_EXPIRES_IN=1h`, `DATABASE_URL` (internal Render PostgreSQL 18 URL in the same region), `JWT_SECRET` and `RESET_CODE_SECRET`. Use independent random secrets of at least 32 bytes each.
- Add `FRONTEND_URL=https://<static-host>`. Only this browser origin gets CORS permission. Keep the backend behind Render's proxy. Verify that rate limiting sees distinct client IPs from Wi-Fi and mobile data and ignores extra leftmost forwarded addresses before adding any further proxy.

## Password recovery via Gmail HTTPS

1. Enable Gmail API in a dedicated Google Cloud project. Configure OAuth consent with only [gmail.send](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send) (`https://www.googleapis.com/auth/gmail.send`). For External Testing, add the sender account as a test user.
2. Create a Web application OAuth client. For manual setup with [Google OAuth Playground](https://developers.google.com/oauthplayground/), register `https://developers.google.com/oauthplayground` as an authorized redirect URI. In Playground settings select **Use your own OAuth credentials**, offline access and consent prompt. Enter your client ID and secret there, authorize only the exact scope above as the sending account, and exchange the authorization code for tokens.
3. Set these secret environment variables on the Render backend only. Never put them in frontend variables, source control, logs or commands.
   - `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET` from that OAuth client
   - `GMAIL_REFRESH_TOKEN` from the exchange for that client
   - `GMAIL_SENDER_EMAIL` matching the authorized mailbox
4. Redeploy and test a reset with a controlled registered account. Check the inbox and spam folder and complete the reset within ten minutes. The public response deliberately does not confirm delivery. The server obtains a fresh access token for each send. No access token setting is required.

**Token lifetime.** With External Testing, [Google expires refresh tokens after seven days](https://developers.google.com/identity/protocols/oauth2#expiration) for this scope. For ongoing service configure the appropriate production consent status, complete any required verification and authorize again. Replace the Render refresh token after expiration or revocation.

Any populated Gmail setting selects Gmail. Partial configuration or delivery failure stops the send without retrying another provider. Leave all four empty to retain Brevo HTTPS with `BREVO_API_KEY` and `BREVO_SENDER_EMAIL`, or leave both providers empty for local Gmail SMTP with `SMTP_USER` and `SMTP_PASSWORD`. SMTP is blocked on Render Free.

## React static site

- Build with `cd frontend && npm ci --include=dev && npm run build`
- Publish `frontend/dist`
- Set `VITE_API_URL=https://<web-service-host>/api` before building. Rebuild after URL changes. Never put secrets in Vite variables.
- Add a **Rewrite** from `/*` to `/index.html`. Reload a nested React route directly to check it.

## First deployment

Use the temporary start command below on the first deployment to a fresh database. If the database has existing tables without Prisma migration history, stop and review baselining first. Never run migrate reset or db push in production.

1. Set temporary backend secrets `BOOTSTRAP_ADMIN_EMAIL` (an inbox you control) and `BOOTSTRAP_ADMIN_PASSWORD` (password manager generated, 24+ random ASCII characters with upper and lower case, a digit and a symbol, maximum 72 bytes).
2. Temporarily replace the web service Start Command with the following. Omit `node prisma/seed.js --apply &&` to skip demo data.

   ```sh
   cd backend && npx prisma migrate deploy && node prisma/create-admin.js && node prisma/seed.js --apply && node src/server.js
   ```

3. Check logs for successful migrations, `Administrator ready` and seed counts. Existing users are never promoted or overwritten. The same active admin and password permit a retry. A conflicting account stops startup. The seed skips matching titles or ISBNs and preserves existing stock. See [seed limitations](backend/prisma/SEED.md). Run `node backend/prisma/seed.js` locally for offline validation only.
4. Verify login and the admin dashboard. Restore the normal Start Command **before** removing both temporary secrets, then redeploy. Never put passwords in commands or logs.
5. Confirm `/healthz` and `/api/health` return 200, check catalogue, sign-in, protected pages and password recovery. Wake the free service before the defense. Check the free database expiration date in Render.
