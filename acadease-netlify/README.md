# AcadEase on Netlify (Functions + Netlify Database)

Layout
- public/index.html                      the whole front end
- netlify/functions/api.mjs              the backend (login, roles, all actions) at /api
- netlify/database/migrations/...        creates the Postgres tables
- netlify.toml, package.json

## Deploy (GitHub route)
1. Create a free GitHub account and a new PRIVATE repo. Upload all files in this folder
   (GitHub > Add file > Upload files). Keep the folder structure.
2. Make a secret: on any computer run  openssl rand -hex 32  (or use a password generator, 40+ random characters).
3. Netlify > Add new site > Import an existing project > GitHub > pick the repo. Leave build settings as they are.
4. Before deploying: Site configuration > Environment variables > add  SESSION_SECRET = your secret.
5. Deploy. Netlify installs @netlify/database, creates the database, and applies the migration.
   If the site shows "Server error", open Netlify > Logs > Functions. If the tables are missing,
   see Netlify's Database docs (netlify database status / migrations apply) and redeploy.
6. Open your site. Log in:  admin@acadease.test / Admin@12345  (created automatically on first request).
7. Users page > add your own admin > log out > log in as it > delete the Starter Admin.

## Differences from the PHP version
- Passwords use scrypt, sessions use a signed cookie, every action is permission-checked on the server.
- Fresh install has no demo students or tasks. Register accounts, approve them as admin, assign class tasks.
- No login rate-limiting yet.
