# Family Tree Viewer

A private, low-cost genealogy web application powered by [Topola](https://github.com/PeWu/topola), hosted on **Azure Static Web Apps (Free tier)**, and backed by **private Azure Blob Storage**.

## Architecture & Security Model

- **Zero public data exposure:** All family tree JSON lives in an Azure Blob Storage container (`family-data`) with `allowBlobPublicAccess: false` and `publicAccess: None`. No personal data or Azure secrets are stored in this repository.
- **No direct browser access to Blob Storage:** The frontend only calls same-origin `GET /api/tree`. The Managed Azure Function validates the authenticated user and reads the JSON server-side using `BLOB_CONNECTION_STRING` stored in Azure Static Web Apps Application Settings.
- **Invite-only access (`$0/mo`):** `web/public/staticwebapp.config.json` restricts `/*` and `/api/*` to users with the `family` role (assigned via SWA Role Management invitations for Microsoft and GitHub accounts). Unauthenticated visitors are redirected (`401 -> 302`) to `/login.html`; signed-in but uninvited users see `/unauthorized.html`.
- **Caching protection:** `/api/tree` returns `Cache-Control: private, no-store` and includes the Blob `ETag` header (ready for future optimistic-concurrency editing).

## Repository Layout

- `schema/family-tree.schema.json` — Topola-compatible JSON schema (`schemaVersion: 1`)
- `data/sample-tree.json` — Fictional 3-generation sample dataset for local dev & tests
- `scripts/validate-tree.mjs` — Validates schema & bidirectional family link integrity
- `scripts/upload-tree.mjs` — Validates a local JSON file and uploads it to private Azure Blob Storage
- `web/` — React + TypeScript + Vite + Topola frontend (`staticwebapp.config.json`, `login.html`, `unauthorized.html`)
- `api/` — Managed Azure Functions (Node.js 20, v4 programming model)
- `infra/main.bicep` — Bicep template for SWA (Free) + private Storage Account + Blob versioning + App Settings
- `.github/workflows/deploy.yml` — Automated validation, unit tests, builds, and SWA deployment

---

## Local Development

### 1. Validate the sample tree
```bash
npm run validate-tree
```

### 2. Install dependencies & run tests
```bash
npm --prefix web install
npm --prefix api install
npm test
npm run build
```

### 3. Run the UI locally (with fictional sample data)
```bash
npm run dev:web
```
In dev mode, Vite serves `data/sample-tree.json` on `/api/tree` and a mock user on `/.auth/me` so you can develop the UI without Azure credentials.

To test against the real Azure Functions API locally (`http://127.0.0.1:7071`):
1. Copy `api/local.settings.example.json` to `api/local.settings.json` (git-ignored).
2. Start the API (`npm run dev:api`) and run `USE_LOCAL_API=true npm run dev:web`.

---

## Deploying to Azure (`~$0/month`)

### 1. Provision Azure resources with Bicep
```bash
az login
az group create --name rg-family-tree --location westus2
az deployment group create \
  --resource-group rg-family-tree \
  --template-file infra/main.bicep \
  --parameters appName=family-tree swaLocation=westus2
```

### 2. Configure GitHub Actions deployment secret
Retrieve the SWA deployment token and add it as a GitHub repository secret named `AZURE_STATIC_WEB_APPS_API_TOKEN`:
```bash
az staticwebapp secrets list --name family-tree --resource-group rg-family-tree --query "properties.apiKey" -o tsv
```
If using GitHub CLI:
```bash
gh secret set AZURE_STATIC_WEB_APPS_API_TOKEN
```
Push to `main` (or trigger the workflow) to deploy `web/` and `api/`.

### 3. Upload your private family tree JSON
Keep your real data in a git-ignored path such as `data/private/tree.json` (matching `schema/family-tree.schema.json`).

```bash
# PowerShell example:
$env:AZURE_STORAGE_CONNECTION_STRING = az storage account show-connection-string --name <your-storage-account> --resource-group rg-family-tree --query connectionString -o tsv
npm run upload-tree -- data/private/tree.json
```
`upload-tree` validates the JSON schema and all parent/spouse/child references before uploading to `family-data/tree.json`.

### 4. Invite family members
1. Open your Static Web App in the **Azure Portal** -> **Role management** -> **Invite**.
2. Choose **Microsoft** or **GitHub** (up to 25 invited users on the Free tier), enter their email/handle, and assign the **`family`** role.
3. Send them the generated invitation link.

#### Notes on Gmail users & >25 users on the Free tier
- **Gmail-only relatives (`$0`):** Anyone can create a free Microsoft account using their existing Gmail address and sign in via the **Continue with Microsoft** button.
- **Scaling past 25 users (`$0`):** The API also checks an optional `ALLOWED_USERS` Application Setting (comma-separated, e.g., `aad:user@outlook.com,github:handle`). If you ever outgrow 25 SWA invitations, you can switch `allowedRoles` in `web/public/staticwebapp.config.json` to `["authenticated"]` and manage the allowlist in `ALLOWED_USERS`.

---

## Future In-Browser Editing Roadmap

The app is structured so adding in-browser editing later requires only incremental additions:
1. Assign trusted editors the `editor` role in SWA Role Management.
2. Add `PUT /api/tree` in `api/src/functions/` checking for the `editor` role, validating the payload, and uploading to Blob Storage with `If-Match: <ETag>` (optimistic concurrency — `GET /api/tree` already returns `ETag`).
3. Enable an Edit drawer in the UI when `/.auth/me` includes `editor`.
