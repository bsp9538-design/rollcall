# Rollcall for Vercel

The `vercel` branch contains the React app and a Vercel Function at `/api/college`. The separate `main` branch hosts compiled GitHub Pages files.

## Deploy from this branch

Select the `vercel` branch as the deployment source, keep the repository root as the project root, and use Vite with `npm run build` and output directory `dist`. Check the deployment's source branch before promoting it. Alternatively, clone just this branch and run the Vercel CLI from its root.

```sh
git clone --single-branch --branch vercel https://github.com/preetambs9538-commits/rollcall.git rollcall-vercel
cd rollcall-vercel
npm ci
npm run build
npm test
npx vercel --prod
```

Manual imports and offline storage work without provider setup. Saved data is local to the browser and site origin. Export a backup from the old site before switching domains.

## College sign-in needs provider registration

The existing HTTP portal cannot be used with this integration. No compatible college provider has been confirmed. Ask the college for an OAuth 2.0 confidential web client with authorization code, PKCE S256, client_secret_post, and permission to read the signed-in student's attendance. Register the exact HTTPS production site root including its trailing slash as the callback. Students enter their credentials on the college site.

Set these server-side production environment variables in Vercel, then redeploy. Keep secrets out of Git and all VITE_ variables.

| Variable | Value |
| --- | --- |
| ROLLCALL_ORIGIN | HTTPS production origin without a path |
| COLLEGE_CLIENT_ID | Registered OAuth client ID |
| COLLEGE_CLIENT_SECRET | Registered high-entropy client secret |
| COLLEGE_AUTHORIZE_URL | Official HTTPS authorization endpoint |
| COLLEGE_TOKEN_URL | Official HTTPS token endpoint |
| COLLEGE_ATTENDANCE_URL | Official HTTPS courses endpoint accepting a Bearer access token |
| COLLEGE_SCOPE | Optional provider scope, defaults to attendance.read |

The course endpoint must accept semester_type and slot_year (2026-27) and return records understood by src/data.ts. Adapt the response mapping to the approved API before launch if necessary. Test with an authorized account before sharing.

One sign-in requests Fall, Winter and Summer. Inline marks, class history and schedules are supported. To fetch separate reports, set COLLEGE_MARKS_URL, COLLEGE_HISTORY_URL and COLLEGE_TIMETABLE_URL to the corresponding approved HTTPS endpoints and configure COLLEGE_SCOPE for those permissions. Each endpoint receives the same semester and year query parameters. The marks and history reports use per-course rows with code, optional slot, and marks or history arrays. The timetable accepts lesson rows or registration data. Test the actual response formats before sharing.

A secure HttpOnly cookie allows ten minutes to finish sign-in. After the callback, the function clears that cookie and uses the provider token for this refresh only. It never saves passwords or access tokens. The ten-minute limit does not apply to saved reports. Records are in local browser storage until replaced, cleared or evicted. Export backups before changing browsers or domains.

A stable token response sub or report student_id enables a private account fingerprint for merging incomplete refreshes. Unavailable semesters stay unchanged. For a matching account, missing subject reports, marks, history and schedules are retained. A different or unverified account requires confirmation before replacement. Use separate browser profiles for different students on shared devices. Without a configured provider the function returns 503 and keeps saved records.

### Mobile sign-in

First visits show the college ID screen. Sign-in stays disabled until the provider is configured. Continue without signing in opens the dashboard. Saved records in any semester open the dashboard directly on later visits.

The browser adds the ID as a login_hint query parameter on the provider authorization URL and requests prompt=login. The college controls whether it honors these parameters or asks for the ID again. The ID may appear in provider logs and browser history. Rollcall does not store it in the saved records. Passwords are entered only on the provider page. After authorization, Rollcall fetches reports and opens the dashboard.
