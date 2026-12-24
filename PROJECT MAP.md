# Aesthenda project map

Use this map for the active preview. Local edits reach Render only after deployment.

## Where things belong

| Location | Purpose |
| --- | --- |
| `production-app/` | Working application served by Render |
| `production-app/app/` | Pages and server actions |
| `production-app/components/` | Shared interface components |
| `production-app/lib/` | Business rules, database access and integrations |
| `production-app/supabase/migrations/` | Versioned database changes; retain the complete history |
| `production-app/scripts/` | Development, migration and verification tools |
| `production-app/tests/` | Automated checks, including database-specific suites |
| `production-app/docs/` | Implementation decisions and handoffs |

## Hosting and data

- GitHub repository: `codewhizkid/theaesthendaproject`.
- Hosted preview branch: `aesthenda-render-preview`.
- Render service: `aesthenda-preview`.
- Hosted preview: https://aesthenda-preview.onrender.com.
- Owner sign-in: `/auth/sign-in`; working salon dashboard: `/dashboard`.
- `/` is still a foundation landing page, not the salon dashboard.
- Local staging launcher pins Supabase project `srwjgtvmlrkdqtxetjuu` (`aesthenda-staging`). The Render build checks the public URL and the restricted database pooler username against this project.
- Real account and appointment information belongs in the database, not GitHub.
- Keep passwords, `.env` files and private keys out of GitHub.

## Branch organization

`aesthenda-render-preview` is the current application branch used by Render. `main` retains the earlier baseline, governing instructions, prototype and reference documents; its README links to this current app. The two branches have separate Git histories and were not forcibly combined. The older dashboard draft PR #1 is closed; its branch is preserved because it contains unique history.


## Development and recovery

See [application instructions](production-app/README.md). Keep older checkouts and reference material separate. The two historical schema drafts and unfinished service add-ons are archived outside this checkout. Preserve all committed migrations. Verify the target database and reconcile its migration history before any changes.

## Database history

Use the GitHub preview branch as the application baseline. Canva snapshots and earlier checkouts are historical evidence. For the deployed version check the live Render commit.

The December review found 31 migration names shared with staging. Compare the local 0001 and 0002 foundation scripts with staging's atomic_business_setup_foundation. Staging also records enable_restricted_staging_runtime and rotate_staging_runtime_verifier. Never copy credential material into source control. Name matches alone do not establish equivalent SQL.

Staging uses Supabase migration history. The local runner uses a separate aesthenda_migrations.applied ledger absent from staging. Reserve full replay for disposable databases. Review pending changes against the actual staging schema before applying them.
