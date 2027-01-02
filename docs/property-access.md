# Private homes and listing review

Visitors can browse the introduction. The API requires sign-in for plan analysis and workspace data. Buyers, owners and builders can make private designs on approved listings. A property belongs to the account that created or imported it. A role label or matching name conveys no ownership.

1. Open the studio and save a private design. Autosave tracks the working draft separately from named designs.
2. The property owner or an administrator can request review of the current layout. This freezes a copy for review.
3. An administrator opens the submission and approves or declines that copy. New changes stay private until another review. A declined revision leaves the previous listing visible.
4. Refresh the workspace to see another account's latest decision. Administrators see all properties and submitted layouts. Personal drafts and named designs stay with their author.

## Admin control center

Choose **Review next** for the oldest pending submission. Older requests without recorded dates come first. Search by property, builder, location or ID and narrow the list by city or status. A published home can also have a pending or declined revision.

Compare the submitted layout with the live version, then return to the submission to confirm publication or rejection. The API rejects decisions on superseded submissions. The admin-only history shows the latest 50 events recorded since this feature was deployed. Refresh listings when the activity alert appears.

## Admin sign-in

Use **Forgot password?** on the sign-in page to recover access. Enter the registered email, verify the six-digit code and choose a new password. Separate workspaces stay separate. Set RECOVERY_AUTH_URL on the API to the Neon Auth branch URL. The server consumes the email sign-in code and issues a short-lived, single-use reset ticket. Neon never receives the workspace password. A single verification permits one successful setup or reset. Changing the password signs out other sessions for this workspace.

For a linked admin, Google, GitHub and the workspace password open the same account. Either linked provider can verify password setup or recovery. Sessions retain their source identity so the server can recheck permissions on each request. A password sign-in cannot reset the password. Five incorrect attempts pause password access for five minutes across both identifiers. Provider login remains available.

## Local setup

Install dependencies with `python -m pip install -r requirements.txt` and `npm ci`. Run `python -m uvicorn main:app --port 8000` and `npm run dev` in separate terminals. Vite proxies /api to the local backend. The default local database is planner.sqlite3. The first run loads starter_properties.json.

Old browser-only credentials and drafts have no verifiable owner. They are not imported. Register again or use OAuth. Matching emails never grant access to another account. Only explicitly paired Google and GitHub administrator records in planner_admin_links share the GitHub owner workspace. Both must still be allowlisted and their verified emails must match. Public registrations remain separate. The old simulated password reset is disabled.

## Release checklist

- Configure persistent PostgreSQL with DATABASE_URL before deploying on Render. The workspace refuses to use temporary storage there. Back up the database before a release.
- Configure GitHub OAuth with GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and GITHUB_REDIRECT_URI. ADMIN_GITHUB_ID must be the numeric GitHub account ID. Configure GOOGLE_CLIENT_ID to match VITE_GOOGLE_CLIENT_ID and set ADMIN_GOOGLE_EMAILS to a comma-separated list of verified Google addresses on the server only. Empty allowlists grant no admin access.
- Set FRONTEND_ORIGIN and CORS_ORIGINS to trusted origins. Set VITE_API_BASE_URL for the Pages build. Keep credentials out of client variables.
- Coordinate API and frontend releases. Verify login with each real provider, check visibility as two users, test approval and rejection, then restart the API and check persistence. The public floorplan status endpoint alone cannot verify these checks.

## Local checks

Run `python -m unittest discover -s tests -p 'test_*.py'` and `npm run build`. With Python Playwright and Chromium installed, run `python tests/property_access.py` from the repository root after a default build without VITE_API_BASE_URL. It routes the built UI to FastAPI with a temporary SQLite database and a simulated admin identity. It does not test provider sign-in or WebGL. Set CHROMIUM to override the browser path.
