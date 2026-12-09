// Starts the real API on a spare port with a throwaway data folder, for tests.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export async function startServer(port, env = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novel-api-test-'))
  const base = `http://127.0.0.1:${port}/api`
  const server = spawn(process.execPath, ['src/server.js'], {
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: dataDir,
      SUPABASE_URL: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      CLOUDINARY_CLOUD_NAME: '',
      REQUIRE_LOGIN: '',
      DOTENV_CONFIG_PATH: path.join(dataDir, 'none.env'),
      ...env,
    },
    stdio: 'pipe',
  })
  let output = ''
  server.stdout.on('data', (chunk) => (output += chunk))
  server.stderr.on('data', (chunk) => (output += chunk))
  const stop = () => {
    server.kill()
    fs.rmSync(dataDir, { recursive: true, force: true })
  }
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(`${base}/health`)).ok) return { base, dataDir, stop }
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  stop()
  throw new Error(`server did not start:\n${output}`)
}
