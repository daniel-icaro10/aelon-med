// Sobe um PostgreSQL local (binários do pacote embedded-postgres) sem Docker.
// Uso: npm run db:start  |  npm run db:stop
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const platformPkg = { win32: "windows-x64", darwin: os.arch() === "arm64" ? "darwin-arm64" : "darwin-x64", linux: "linux-x64" }[process.platform];
const pkgDir = path.resolve("node_modules", "@embedded-postgres", platformPkg);
const bin = (name) => path.join(pkgDir, "native", "bin", process.platform === "win32" ? `${name}.exe` : name);

const dataDir = path.resolve(".pgdata");
const port = "5433";
const action = process.argv[2] ?? "start";
const run = (cmd, args) => execFileSync(bin(cmd), args, { stdio: "inherit" });

if (action === "stop") {
  run("pg_ctl", ["-D", dataDir, "stop", "-m", "fast"]);
  process.exit(0);
}

if (!existsSync(dataDir)) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), "aelonpw-"));
  const pw = path.join(tmp, "pw");
  writeFileSync(pw, "aelon\n");
  run("initdb", ["-D", dataDir, "-U", "aelon", "--pwfile", pw, "-A", "scram-sha-256", "-E", "UTF8", "--locale=C"]);
  rmSync(tmp, { recursive: true, force: true });
}

execFileSync(bin("pg_ctl"), ["-D", dataDir, "-l", path.join(dataDir, "server.log"), "-o", `-p ${port}`, "-w", "start"], { stdio: "ignore" });
process.env.PGPASSWORD = "aelon";
try {
  execFileSync(bin("createdb"), ["-h", "localhost", "-p", port, "-U", "aelon", "aelon"], { stdio: "ignore" });
} catch { /* já existe */ }
console.log(`PostgreSQL local em postgresql://aelon:aelon@localhost:${port}/aelon`);
