# Family Lists

Angular and AWS Amplify application for shared household lists.

## Project structure

```text
src/app/
  core/data/                 Amplify browser client and household list store
  features/auth/             Sign-in and account flows
  features/lists/            List overview and item management
  features/household/        Household membership and settings
  shared/styles/             Reusable application styles
migrations/                  Amplify Gen 3 Postgres schema and access policies
README.md                    Setup and deployment instructions
```

Family Lists uses verified accounts and private household membership. Admins share email-bound, single-use invitation links manually. Open list screens refresh every five seconds while visible.

## Local development

Start Docker Desktop and use the pinned Node runtime and current AWS CLI:

```bash
nvm use
npm ci
aws amplifygen3 local run
```

Open the app URL printed by Amplify, and use the printed Mailpit URL for local verification and password reset emails. The Angular build and dev scripts receive only the backend URL and browser publishable key from Amplify.

## Google sign-in

The app shows **Continue with Google** when Amplify advertises Google as a sign-in method. Email/password remains available. A verified Google account does not grant household access automatically: invite acceptance still requires the invited email and a valid invitation.

1. Create a **Web application** OAuth client in Google Cloud. Register `<Amplify backend URL>/auth/callback/google` as an authorized redirect URI. Use the backend endpoint, not the Angular app URL. For the local stack, use the backend URL printed by `aws amplifygen3 local run`.
2. Add `socialProviders` to the auth block for the environment you want to enable. For local development this is `backend.auth`. For a preview-only rollout, use `env.preview.backend.auth` and copy the existing auth settings into that block first; environment-level auth replaces the entire root auth block.

   ```jsonc
   "socialProviders": {
     "google": {
       "clientId": "YOUR_WEB_CLIENT_ID.apps.googleusercontent.com",
       "clientSecret": "${env:GOOGLE_CLIENT_SECRET}"
     }
   }
   ```

3. Set `GOOGLE_CLIENT_SECRET` in the gitignored `.secrets/client_secrets.env` for local development, or as a secret with **BACKEND** scope in the target Amplify environment. Never put its value in the config, browser bundle, or chat. Restart the local stack or redeploy preview, then test with a Google account allowed by the OAuth consent screen.

## Verification

```bash
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
node scripts/check-family-lists-local.mjs
```

The last command requires the local stack. It creates three throwaway local accounts and a test household, checks authorization and shared writes, and deletes those fixtures afterward. Set `FAMILY_LISTS_LOCAL_URL` if the loopback gateway is not on port 3001.

## AWS preview deployment

Authenticate with the configured AWS profile, then deploy the working tree to the preview environment:

```bash
export AWS_PROFILE=agent-toolkit-301979695633
export AWS_REGION=us-east-2
aws amplifygen3 deploy --app varghese-house-app -e preview --logs
```

Production deployment and production database changes require explicit approval. Review migrations, authorization tests, cost, and the preview deployment before promotion.
