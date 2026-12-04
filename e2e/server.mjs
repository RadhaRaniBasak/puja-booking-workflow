// Starts a throwaway in-memory MongoDB, builds the app, then `next start` against it, for
// Playwright's webServer. A production build avoids dev-mode compile delays that make tests flaky.
// Nothing touches the real database in .env.local.
import { spawn, spawnSync } from 'node:child_process';
import { MongoMemoryServer } from 'mongodb-memory-server';

const port = process.env.E2E_PORT ?? '3200';
const mongo = await MongoMemoryServer.create();
const env = { ...process.env, MONGODB_URI: mongo.getUri('aaradhya_e2e') };

if (!process.env.E2E_SKIP_BUILD) {
  const build = spawnSync('npx', ['next', 'build'], { stdio: 'inherit', env });
  if (build.status !== 0) {
    await mongo.stop();
    process.exit(build.status ?? 1);
  }
}
const next = spawn('npx', ['next', 'start', '-p', port], { stdio: 'inherit', env });

const shutdown = async () => {
  next.kill('SIGTERM');
  await mongo.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
next.on('exit', async (code) => {
  await mongo.stop();
  process.exit(code ?? 0);
});
