# OVS Takehome

Full-stack take-home for a small LMS slice: students, courses, enrollments, and related data. The repo has a Next.js frontend, a PHP backend folder for your API work, and a MySQL starter schema with seed data.

## Prerequisites

- Node.js 18+ and npm
- PHP 8.x with the `pdo_mysql` extension (for the backend API)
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

This creates the `ovs_takehome` database with sample students, courses, and enrollments.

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

The PHP API lives under `backend-php/` and talks to the `ovs_takehome` MySQL database via PDO.

Connection settings are read from environment variables (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`), with defaults matching a local MySQL install (`127.0.0.1:3306`, `root`, no password). To override them, copy the example env file:

```bash
cp backend-php/.env.example backend-php/.env
```

Run the API with PHP's built-in server from the repository root:

```bash
php -S localhost:8000 -t backend-php
```

Then try the courses endpoint:

```bash
curl "http://localhost:8000/get_courses.php?student_id=1"
curl "http://localhost:8000/get_courses.php?student_id=1&status=in_progress"
```

CORS is configured to allow requests from `http://localhost:3000` (the Next.js dev server).

Press `Ctrl+C` in that terminal to stop the server. If it was started in the background instead, stop it with:

```bash
pkill -f "php -S localhost:8000"
```
