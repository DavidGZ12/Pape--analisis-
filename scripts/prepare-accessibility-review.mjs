import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const runtime = resolve(".review-local");
const config = resolve(runtime, "supabase/config.toml");
mkdirSync(resolve(runtime, "supabase"), { recursive: true });
if (!existsSync(config)) {
  const source = readFileSync("supabase/config.toml", "utf8")
    .replace(/^project_id\s*=.*$/m, 'project_id = "plb-accessibility-534"')
    .replace("port = 54321", "port = 55321")
    .replace("port = 54322", "port = 55322")
    .replace("shadow_port = 54320", "shadow_port = 55320");
  writeFileSync(config, source);
  cpSync("supabase/migrations", resolve(runtime, "supabase/migrations"), { recursive: true });
} else {
  throw new Error("Ya existe un entorno de revisión. Usa el entorno existente o consulta la guía antes de recrearlo.");
}
