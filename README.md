# Green Club – Mobile Fasting

An environmental analytics platform for college Green Club cohorts to track student mobile fasting sessions, estimate electricity and financial savings, and persist all records directly into GitHub JSON files via Netlify Serverless Functions.

## Repository Structure

```
green-club/
├── data/
│   ├── studentdata.json
│   ├── switchoff.json
│   └── settings.json
├── src/
│   ├── components/
│   ├── context/
│   ├── pages/
│   ├── services/
│   ├── types/
│   └── utils/
├── netlify/
│   └── functions/
│       └── github-data.ts
├── server.ts
├── .env.example
├── .gitignore
├── netlify.toml
├── package.json
└── README.md
```

## 1. Create a Fine-Grained GitHub Personal Access Token

1. Go to **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens**.
2. Click **Generate new token**.
3. Set **Repository access** to **Only select repositories** and choose your Green Club repository (a private repository is strongly recommended).
4. Under **Repository permissions**, grant:
   - **Contents**: `Read and write`
5. Generate and copy the token (`github_pat_...`). Never commit this token to git or expose it in frontend code.

## 2. Configure Environment Variables

Copy `.env.example` to `.env` for local development, or configure these exact variables in **Netlify Site Configuration → Environment variables**:

```env
GITHUB_TOKEN=github_pat_your_token_here
GITHUB_OWNER=your_github_username
GITHUB_REPO=your_repository_name
GITHUB_BRANCH=main
APP_ACCESS_CODE=your_club_member_passcode
ADMIN_ACCESS_CODE=your_admin_passcode
SESSION_SECRET=random_32_byte_hex_string
```

- `APP_ACCESS_CODE`: Required for registering/updating students and logging/editing/deleting fasting sessions.
- `ADMIN_ACCESS_CODE` *(optional)*: If set, restricts `settings.json` updates and student deletion to administrators; otherwise `APP_ACCESS_CODE` grants admin access.

## 3. Deploy to Netlify

1. Push this repository to GitHub (preferably as a **private** repository).
2. In Netlify, choose **Add new site → Import an existing project** and select the repository.
3. Netlify automatically reads `netlify.toml`:
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Functions directory: `netlify/functions`
4. Add all environment variables from Step 2 in Netlify's dashboard and deploy.

### Skipping Unnecessary Builds on Data-Only Commits

Every time a student logs a session, `netlify/functions/github-data.ts` commits an update to `data/*.json`. The included `netlify.toml` configures Netlify's build ignore command:

```toml
[build]
  ignore = "git diff --quiet $CACHED_COMMIT_REF $COMMIT_REF -- . ':!data/'"
```

Because the frontend fetches live data from `/.netlify/functions/github-data` (proxied at `/api/github-data`) at runtime, commits touching only `data/` will automatically skip redundant Netlify rebuilds while newly committed data appears immediately on refresh.

## 4. Local Development & Testing

```bash
npm install
npm run dev
```

Run the calculation & analytics unit tests:

```bash
npx --yes tsx --test src/utils/calculations.test.ts src/utils/analytics.test.ts
```
