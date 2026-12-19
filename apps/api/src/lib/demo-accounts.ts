/**
 * Central definition of the Biznovia demonstration accounts.
 *
 * These credentials exist ONLY for local development and explicitly
 * configured demonstration environments.  They are seeded into the
 * database by `prisma/seed.ts` (bcrypt-hashed, never stored in
 * plaintext) and are served to the login page's Testing section by
 * `GET /api/auth/demo-credentials`, which is disabled unless the
 * DEMO_LOGIN_PANEL environment variable is set to "true" AND the
 * server is not running in production mode.
 *
 * They are NOT production credentials and must never be used in a
 * real deployment.
 *
 * NOTE: Demo email addresses use the @bizbloom.demo domain. These
 * addresses are stored in the database and must not be changed without
 * a corresponding database migration to update existing records.
 */
export interface DemoAccount {
  role: "ADMIN" | "TEACHER" | "STUDENT";
  name: string;
  username: string;
  email: string;
  password: string;
}

export const DEMO_SCHOOL = {
  name: "Greenwood High",
  slug: "greenwood-high",
} as const;

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    role: "ADMIN",
    name: "School Admin",
    username: "admin",
    email: "admin@bizbloom.demo",
    password: "admin123",
  },
  {
    role: "TEACHER",
    name: "Ms. Patel",
    username: "teacher",
    email: "teacher@bizbloom.demo",
    password: "teacher123",
  },
  {
    role: "STUDENT",
    name: "Aarav Sharma",
    username: "student1",
    email: "student1@bizbloom.demo",
    password: "student123",
  },
] as const;

export function findDemoAccount(role: DemoAccount["role"]): DemoAccount | undefined {
  return DEMO_ACCOUNTS.find((a) => a.role === role);
}
