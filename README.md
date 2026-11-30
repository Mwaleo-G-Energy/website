# Mwaleo Green Energy website

Storefront for Mwaleo Green Energy, an authorised Felicity Solar dealer in Nairobi. Next.js 14 with a Wix headless store, hosted on Vercel.

`AGENTS.md` is the project guide: the business facts, design direction, environment variables and the rules for working in this repo. Read it before changing anything.

## Commands

Install with `npm ci --ignore-scripts`, then:

- `npm run dev` starts the site locally.
- `npm test` runs the tests.
- `npm run lint` and `npm run typecheck` check the code.
- `npm run build` makes the production build.

Wix settings live in Vercel and in `.env.local`, never in the repository. `.env.example` lists the names.

## Branches

Work on a branch from `develop` and open a pull request into `develop`. `main` is the live site.
