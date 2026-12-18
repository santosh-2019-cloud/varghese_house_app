# Family Lists

Angular and AWS Amplify application for shared household lists.

## Project structure

```text
src/app/
  core/data/                 Demo data and application data services
  features/auth/             Sign-in and account flows
  features/lists/            List overview and item management
  features/household/        Household membership and settings
  shared/styles/             Reusable application styles
amplify/
  auth/                      Authentication configuration documentation
  data/                      Schema and authorization documentation
  backend.ts                 Reserved backend entry point
README.md                    Setup and deployment instructions
```

The deployed app currently uses temporary in-memory demo data. Authentication and database authorization are staged for implementation.

## Local development

Use the pinned Node runtime:

```bash
nvm use
npm install
npm start
```

Open `http://localhost:4200/`.

## Verification

```bash
npm run build
npm test -- --watch=false --browsers=ChromeHeadless
```

## AWS preview deployment

Authenticate with the configured AWS profile, then deploy the working tree to the preview environment:

```bash
export AWS_PROFILE=agent-toolkit-301979695633
export AWS_REGION=us-east-2
aws amplifygen3 deploy --app varghese-house-app -e preview --logs
```

Production deployment and production database changes require explicit approval. Review migrations, authorization tests, cost, and the preview deployment before promotion.
