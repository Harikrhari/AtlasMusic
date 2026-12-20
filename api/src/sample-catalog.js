// Loads the same fictional sample catalog the web client uses (web/data.js),
// so local runs and the demo page show identical data.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const file = fileURLToPath(new URL("../../web/data.js", import.meta.url));
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(file, "utf8"), sandbox);
export const SAMPLE = sandbox.window.ONDINE_DATA;
