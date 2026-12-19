const app = require('./app');
const env = require('./config/env');
const { connectDb } = require('./config/db');
const { getSettings, User } = require('./models');
const { seedDemoData } = require('./seed');

async function main() {
  await connectDb();
  // First run in development: create demo data so there is something to look at.
  if (env.nodeEnv !== 'production' && process.env.AUTO_SEED !== 'false' && (await User.countDocuments()) === 0) {
    console.log('Empty database: creating demo data...');
    await seedDemoData();
  }
  await getSettings(); // make sure the settings document exists
  if (env.runJobsInApi) require('./jobs').startJobs();
  const srv = app.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));
  srv.on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${env.port} is already in use. Set PORT in server/.env (and VITE_API_PROXY for the client) to a free port.` : e.message);
    process.exit(1);
  });
}

main().catch((e) => {
  console.error('Failed to start server:', e.message);
  process.exit(1);
});
