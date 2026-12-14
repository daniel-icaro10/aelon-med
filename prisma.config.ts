import "dotenv/config";
import { defineConfig } from "prisma/config";

// `prisma generate` (roda no npm install) não precisa do banco: a URL só é
// exigida pelos comandos que conectam (migrate, db seed), que falham com aviso claro sem ela.
const url = process.env.DATABASE_URL;

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx --conditions=react-server prisma/seed.ts",
  },
  ...(url ? { datasource: { url } } : {}),
});
