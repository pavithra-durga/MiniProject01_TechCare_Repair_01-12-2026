# Deploy TechCare on Render

TechCare uses the existing Supabase project, one Render Free Python Web Service, and one Render Static Site. The root [`render.yaml`](render.yaml) declares both services. Keep the repository's exported ML pipelines, images, and charts in Git; Render builds from the pushed commit, not from your local files.

## Before deployment

1. Use Python 3.12.13 and Node.js 22.22.0. The production Python packages are pinned in `requirements.txt`; the frontend uses `npm ci` and its lockfile.
2. Review the files that will be pushed with `git status --short` and `git ls-files --others --exclude-standard`. Commit the application, `machine_learning/models/final/`, `frontend/public/images/`, and the evaluation charts. Do not commit `.env`, `frontend/.env.local`, virtual environments, `node_modules`, build output, or caches. Confirm with `git check-ignore .env frontend/.env.local`.
3. Push to the existing GitHub repository. It is currently public; change its visibility in GitHub settings first if you want the source private. Changing repository visibility can affect existing links and access.

## Create services

1. Create a [Render account](https://dashboard.render.com/register) and connect GitHub. Authorize the existing TechCare repository.
2. In the Render Dashboard, choose **New → Blueprint**, select this repository and its branch, and apply `render.yaml`. The Blueprint creates `techcare-api` and `techcare-web` on the free plan. Do not add a Render database or paid instance.
3. Supply each prompted `sync: false` value directly in Render. Values from the root `.env` go only to the backend. The public Supabase URL and publishable key may also be supplied to the frontend build. Never place `SUPABASE_KEY` or `GEMINI_API_KEY` in a `VITE_` variable.
4. Wait for both builds and copy their actual `https://...onrender.com` URLs. The backend URL is set automatically as `VITE_API_BASE_URL` for the static build, and the frontend origin as backend `CORS_ORIGINS`. If a service is renamed, check those Blueprint references. Redeploy the frontend if its build-time variables change.

| Render service | Variable | Value/source |
| --- | --- | --- |
| API | `SUPABASE_URL` | Existing Supabase project URL from root `.env` |
| API | `SUPABASE_KEY` | Existing **server-side** Supabase key from root `.env` |
| API | `SUPABASE_ANON_KEY` | Same project's publishable key; used to verify user tokens |
| API | `GEMINI_API_KEY` | Existing Gemini key from root `.env` |
| API | `GEMINI_MODEL` | `gemini-3.5-flash-lite` by default; use a model available to your Gemini project |
| API | `GEMINI_TIMEOUT_SECONDS` / `GEMINI_MAX_ATTEMPTS` | `40` / `2` by default |
| API | `CORS_ORIGINS` | Automatically uses the exact frontend HTTPS origin |
| API | `PYTHON_VERSION` | `3.12.13` |
| Static site | `VITE_SUPABASE_URL` | Existing Supabase project URL |
| Static site | `VITE_SUPABASE_ANON_KEY` | Same project's **publishable** key |
| Static site | `VITE_API_BASE_URL` | Automatically uses the API HTTPS URL |
| Static site | `NODE_VERSION` | `22.22.0` |

The Blueprint uses `pip install -r requirements.txt`, `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`, `npm ci && npm run build`, and publishes `frontend/dist`. The backend health check is `/health`. The static site rewrite serves the React app at its routes.

## Configure Supabase Auth

In the **existing** Supabase project, open **Authentication → URL Configuration**. Set **Site URL** to the actual Render frontend URL, for example `https://techcare-web.onrender.com`. Add these exact production **Redirect URLs** (substitute the actual host):

- `https://techcare-web.onrender.com/?auth=login` for email verification and resend.
- `https://techcare-web.onrender.com/?auth=update-password` for password reset.

Retain the local development redirects if needed: `http://127.0.0.1:5179/?auth=login` and `http://127.0.0.1:5179/?auth=update-password`. Keep email confirmation enabled in **Authentication → Providers → Email**. A trusted administrator must assign `app_metadata.techcare_role` (`staff` or `owner`) to approved users through an administrative Supabase method. Registration itself does not grant workspace access. Do not assign roles through user-editable metadata.

## Verify the public deployment

1. Open `<API URL>/health` and `<API URL>/docs`. Confirm the health response and API documentation.
2. Open the frontend URL. Check that unauthenticated workshop/API requests return 401/403 and the site directs the user to login.
3. Sign in with an email-confirmed, administrator-approved staff or owner account. Check the dashboard, customers, devices, orders, inventory, invoices, AI assistant, repair prediction, and analytics. These checks require live credentials; do not create or change business records solely to test deployment.
4. Confirm actual Gemini responses and ML predictions, images, charts, light/dark themes, and a mobile viewport. Review browser console and Network for errors. The AI assistant must label any offline fallback; repair estimates must come from the trained ML endpoint.
5. Expect a cold start after about 15 minutes of inactivity on Render Free. The client allows additional time for API requests. Free service filesystems are ephemeral; TechCare business data remains in Supabase.

## Updating

Commit and push a reviewed change to the connected branch. Render redeploys the services automatically when auto-deploy is enabled. For a new `VITE_` value, update the Static Site environment and redeploy; Vite embeds those public values during its build. For private values, update only the API environment. Recheck `/health`, the site, and a signed-in workflow after deployment.

Render references: [Blueprints](https://render.com/docs/blueprint-spec), [Free plan](https://render.com/docs/free), [Python version](https://render.com/docs/python-version), [Static sites](https://render.com/docs/static-sites). Supabase reference: [Redirect URL configuration](https://supabase.com/docs/guides/auth/redirect-urls).
