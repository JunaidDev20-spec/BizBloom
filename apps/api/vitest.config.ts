import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    root: ".",
    include: ["src/**/*.test.ts"],
    testTimeout: 30000,
    fileParallelism: false,
    env: {
      // Pin the demo-login panel ON for the test process so the two
      // /api/auth/demo-credentials tests are deterministic.  Without
      // this, an ambient DEMO_LOGIN_PANEL (or NODE_ENV=production) in
      // the invoking shell silently overrides .env (dotenv never
      // replaces existing variables) and those tests fail.
      DEMO_LOGIN_PANEL: "true",
      NODE_ENV: "test",
    },
  },
});
