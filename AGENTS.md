# Repository Guidelines

## Project Structure

This repository contains a NestJS backend in `backend/nestjs-practice/` and a Vue 3 frontend in `vuejs-practice/`. Backend modules belong under `src/` and tests under `test/`; keep controllers, services, entities, and DTOs focused on their separate responsibilities. Frontend code and views live under `src/`, with static assets in `public/`. Preserve the existing folder structure when adding features.

## Development Commands

Run commands from the relevant app directory:

- Backend: `npm run start:dev` starts Nest in watch mode; `npm run build` builds it; `npm test` runs Vitest; `npm run test:e2e` runs end-to-end tests; `npm run lint` runs Oxlint.
- Frontend: `npm run serve` starts Vue locally; `npm run build` creates the production bundle; `npm run lint` runs Vue CLI linting.

## Style and Testing

Use TypeScript and follow nearby formatting and naming patterns. Backend formatting is available with `npm run format`; Vue lint and Prettier rules are configured in its package manifest. Add or update focused tests alongside behavior changes, following existing `*.spec.ts` conventions. Run relevant build, lint, and test commands after code changes, and report failures rather than omitting them.

## Architecture and Security

The service provides anonymous emotional expression and discussion, using NestJS, TypeORM, MySQL, Socket.IO, Vue 3, Tailwind CSS, and TypeScript. Use dependency injection and TypeORM repositories. Keep controllers, services, entities, and DTOs focused on separate responsibilities; validate DTOs with `class-validator` and keep API response shapes consistent. Require authentication for protected APIs. Enforce ownership, block relationships, and permissions on the server for HTTP routes and Socket.IO events; prevent IDOR and unauthorized emotion/comment edits or interactions between blocked users. Apply request rate limits and provide reporting flows. Minimize stored personal data and avoid unnecessary packages.

## Database and Configuration

Check existing entities and database assumptions before schema changes. Review generated migrations before applying them. Never use `synchronize: true` in production or reset/delete database data without explicit approval. Keep MySQL passwords and JWT secrets in environment configuration, never in source control.

## Changes and Pull Requests

Before editing, inspect related code and explain the target files and planned changes. Keep changes scoped. After each step, report changed files and verification results in Korean using beginner-friendly language. After code changes, run relevant builds and tests; disclose failures, investigate their causes, and fix them when possible. Recent commits use short prefixes such as `add:` and `fix:`; follow that pattern with a concise description. Pull requests should summarize behavior changes, list verification commands and results, link related issues, and include screenshots for visible frontend changes. Never reset or delete database data, deploy, or use Git force commands without approval.
