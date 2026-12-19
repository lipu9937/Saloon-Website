# Deployment notes

1. **Database:** create a MongoDB Atlas cluster and set `MONGODB_URI` on the server.
2. **Server:** deploy `server/` to Render, Railway, Fly.io or any Node 18+ host.
   Set `NODE_ENV=production`, a long random `JWT_SECRET`, `CLIENT_URL` (your site origin) and provider variables.
   Start command: `npm start`. Keep `RUN_JOBS_IN_API=true` for a single instance. If you run several API instances,
   set it to `false` and run exactly one `npm run worker` process so reminders are not duplicated.
3. **Client:** `cd client && npm run build`, then host `client/dist` on Vercel, Netlify or any static host.
   Set `VITE_API_URL` to the API origin at build time and add a rewrite of all paths to `index.html` (single-page app).
4. **Messaging:** set `MESSAGING_PROVIDER=twilio` plus the Twilio variables. Use sandbox numbers until templates and sender IDs are approved.
5. **Telephony:** point your provider's missed-call webhook at `https://<api-host>/api/webhooks/telephony/call` and set `TELEPHONY_WEBHOOK_SECRET`.
6. **Backups:** enable Atlas backups and test a restore. Create the owner account with `npm run seed` only on an empty database, then change the demo passwords or delete the demo users.
