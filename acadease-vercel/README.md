# AcadEase on Vercel (Function + Neon Postgres)
- public/index.html  front end
- api/index.js       backend at /api (creates its own tables on first request)

Deploy
1. Upload all files to a new private GitHub repo (keep the folders).
2. vercel.com > sign up with GitHub > Add New > Project > import the repo. Framework Preset: Other. Do not deploy yet if you can add the settings first.
3. Project > Storage > create a Postgres database from the Marketplace (Neon) and connect it to the project.
   Check Settings > Environment Variables: DATABASE_URL (or POSTGRES_URL) should now exist.
4. Settings > Environment Variables > add SESSION_SECRET = 40+ random characters (all environments).
5. Deploy (or Deployments > ... > Redeploy). Open the site and log in: admin@acadease.test / Admin@12345
6. Users page > add your own admin > log in as it > delete the Starter Admin.
