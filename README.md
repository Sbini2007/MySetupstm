This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

### Account storage

Production deployments require a Neon PostgreSQL connection string in the `DATABASE_URL` environment variable. The account and setup tables are created automatically when their stores are first used. On first setup-store access, existing `data/track-setups.json` content is copied into Neon if its setup table is empty. Local development without `DATABASE_URL` continues to use the ignored JSON files in `data/`.

### Google OAuth

Configure these environment variables in the Vercel production environment:

- `NEXTAUTH_URL=https://mysetups.site`
- `NEXTAUTH_SECRET=<a long random secret>`
- `GOOGLE_CLIENT_ID=<Google OAuth client ID>`
- `GOOGLE_CLIENT_SECRET=<Google OAuth client secret>`

In Google Cloud Console, add `https://mysetups.site/api/auth/callback/google` to the authorized redirect URIs. Keep `http://localhost:3000/api/auth/callback/google` for local development.

### Account race setup archive

Each account can create championship folders and save full setup snapshots for races. A saved entry includes the circuit, race date, setup parameters, and optional notes. The official MySetups race setup can be loaded as a starting point and edited before saving. Setup snapshots are stored in Neon and are private to the account that created them.

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
