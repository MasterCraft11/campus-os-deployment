# Free deployment: Campus OS

This setup uses **two Render Free Docker web services + Supabase Free**:

- `campus-os-web`: the Next.js application and its API routes.
- `campus-os-face`: the Python FastAPI/OpenCV face-recognition API.
- Supabase: PostgreSQL database and private file storage.

The two Render services are separate so OpenCV/SFace model memory does not compete with the Next.js server's memory. The face API is called server-to-server using its private service token. It is not called directly by the browser.

## Deployment files

- `Dockerfile` builds and runs the Next.js app.
- `services/face-attendance/Dockerfile` installs Python dependencies, downloads both ONNX models, and verifies their pinned SHA-256 hashes before the service can start.
- `prisma/schema.postgresql.prisma` is the hosted PostgreSQL schema. The existing `prisma/schema.prisma` remains SQLite for local development.
- Academic attachments, temporary classroom photos, and candidate crops use private Supabase Storage buckets when Supabase credentials are configured. Local development retains its existing filesystem behavior.
- The face-service client allows up to 85 seconds for face operations and retries transient failures, accounting for Render's cold start.

## 1. Create Supabase resources

1. Create a Supabase project on the Free plan.
2. In **Storage**, create two **private** buckets:
   - `campus-academic-files`
   - `campus-photo-attendance`
3. Copy the project URL and the **service_role** key from Project Settings → API. Keep the service-role key secret; it must only be stored in Render environment variables.
4. In Project Settings → Database, copy both connection strings:
   - `DATABASE_URL`: use the **Transaction pooler** connection string (port `6543`) and append `?pgbouncer=true&connection_limit=1` (or use `&` if it already has query parameters).
   - `DIRECT_URL`: use the **Session pooler** connection string (port `5432`) for schema push operations.
5. Preserve the password and URL-encode special characters in it.

## 2. Create the production database schema

From the project root, set `DIRECT_URL` in your local shell to the Supabase Session pooler connection string, then run:

```bash
npx prisma db push --schema=prisma/schema.postgresql.prisma
```

Do not run `prisma/seed.ts` against a database containing real student data. The seed script is for demo setup and deletes/recreates records.

## 3. Deploy both services to Render

1. Push this project to a GitHub repository you control.
2. In Render, choose **New → Blueprint** and select the repository containing `render.yaml`.
3. Render creates two Free Docker web services. Supply the requested secret values:

   **For `campus-os-web`:**
   - `DATABASE_URL`
   - `DIRECT_URL`
   - `AUTH_SECRET` (generate with `openssl rand -base64 32`)
   - `FACE_ENCRYPTION_KEY` (generate with `openssl rand -hex 32`)
   - `FACE_SERVICE_TOKEN` (generate with `openssl rand -hex 32`)
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `FACE_SERVICE_URL` (after the face service is created, set this to its HTTPS URL, e.g. `https://campus-os-face.onrender.com`)

   **For `campus-os-face`:**
   - Set `FACE_SERVICE_TOKEN` to the exact same value as the web service.

4. Deploy the face service and wait for `/health` to become healthy. Its Docker build downloads and verifies the ONNX models.
5. Copy the face service's public `onrender.com` URL into `FACE_SERVICE_URL` on `campus-os-web`, then deploy/redeploy the web service.

## 4. First-run checks

- Open `https://YOUR-WEB-SERVICE.onrender.com/api/health`; it should return `{"status":"ok","service":"campus-os"}`.
- Sign in, then open `/api/photo-attendance/health`. It should report the face service online, `modelHashesVerified: true`, and the current threshold status.
- Create or import demo accounts using your own safe process. Do not expose real student passwords or use the destructive seed script on a populated database.
- Enrol consenting volunteers with the existing admin face-enrolment workflow, then test with new photos under realistic classroom conditions.
- Upload one academic attachment and one attendance photo session, then verify the files remain available after a service restart.

## Free-tier limitations

- Each Render Free web service sleeps after 15 minutes without inbound traffic and typically takes about one minute to wake. Since the web and face services are separate, their cold starts may overlap or occur one after the other. The first face request can wait up to 85 seconds before failing.
- Render grants 750 free instance-hours per workspace per month, shared across services. Two services running continuously together would use that allowance in about half a month; they sleep when idle, so an intermittent student demo should consume much less.
- Supabase Free currently includes 500 MB database and 1 GB storage. Free projects can pause after a week of low database activity.
- These are hobby/demo tiers, not production SLAs. Keep backups of your database and uploaded materials.

## Important project-specific caveats

- The ZIP did not contain `services/face-attendance/models/` or `services/face-attendance/demo-data/` because both are ignored by `.gitignore`. The face Dockerfile downloads the exact two model files and verifies their pinned hashes. Optional demo-gallery assets are still not included; the live enrolment-and-attendance workflow does not depend on those assets.
- Face-matching thresholds in the source are explicitly marked `UNTUNED`. Successful startup and model loading do **not** establish recognition accuracy. Calibrate thresholds using a labelled, consented volunteer dataset before relying on automatic attendance; keep teacher review enabled for uncertain matches.
- Store only data you have permission to process. Use private storage buckets and never expose the Supabase service-role key in browser code.
