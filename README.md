# OVS Takehome

Full-stack take-home for a small LMS slice: students, courses, enrollments, and related data. The repo has a Next.js frontend, a PHP backend folder for your API work, and a MySQL starter schema with seed data.

## Prerequisites

- Node.js 18+ and npm
- MySQL 8.x (for the database)

## Project layout

- `frontend-next/` — Next.js (App Router) UI
- `backend-php/` — PHP API (implement here)
- `db/schema_and_seed.sql` — database schema and seed data

## Database

From the repository root, create and seed the database:

```bash
mysql -u root -p < db/schema_and_seed.sql
```

This creates the `ovs_takehome` database with sample students, courses, and enrollments so you can focus on the feature instead of boilerplate.

## Frontend — install & run

From the repository root:

```bash
cd frontend-next
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The app hot-reloads as you edit files under `frontend-next/app`.

Other useful scripts (run from `frontend-next`):

```bash
npm run build   # production build
npm start       # serve production build
npm run lint    # ESLint
```

## Backend

Implement your PHP API under `backend-php/` and point it at the `ovs_takehome` MySQL database. Wire the Next.js frontend to those endpoints as needed for the assignment.
