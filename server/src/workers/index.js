// Run background jobs as their own process: `npm run worker`
// (set RUN_JOBS_IN_API=false for the API when you do this)
const { connectDb } = require('../config/db');
const { startJobs } = require('../jobs');

connectDb()
  .then(startJobs)
  .catch((e) => { console.error(e); process.exit(1); });
