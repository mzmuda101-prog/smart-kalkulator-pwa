// @ts-check
// Sprawdza, czy katalog docs/testerzy/osoby.md poprawnie się parsuje i czy pick.mjs
// zawsze zachowuje wymagany miks urządzeń (min. 2 telefony, 1 iPad, 1 komputer przy n >= 4).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseOsoby, pick } from "../scripts/tester/pick.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const md = fs.readFileSync(path.join(root, "docs/testerzy/osoby.md"), "utf8");
const osoby = parseOsoby(md);

assert.ok(osoby.length >= 12, `oczekiwano co najmniej 12 osób, jest ${osoby.length}`);
const ids = new Set(osoby.map((o) => o.id));
assert.equal(ids.size, osoby.length, "duplikaty id w osoby.md");

for (let seed = 1; seed <= 20; seed++) {
  const team = pick(osoby, { n: 6, seed });
  assert.equal(team.length, 6, `seed ${seed}: oczekiwano 6 osób`);
  assert.equal(new Set(team.map((o) => o.id)).size, 6, `seed ${seed}: powtórzone osoby`);
  const phones = team.filter((o) => o.device === "iphone" || o.device === "iphone-landscape").length;
  const ipads = team.filter((o) => o.device === "ipad").length;
  const desktops = team.filter((o) => o.device === "desktop").length;
  assert.ok(phones >= 2, `seed ${seed}: za mało telefonów (${phones})`);
  assert.ok(ipads >= 1, `seed ${seed}: brak iPada`);
  assert.ok(desktops >= 1, `seed ${seed}: brak desktopu`);
}

const notesTeam = pick(osoby, { n: 3, area: "notatnik", seed: 42 });
assert.ok(notesTeam.length >= 2, "za mało osób dla obszaru notatnik");
assert.ok(notesTeam.every((o) => o.areas.includes("notatnik")));

const byIds = pick(osoby, { ids: ["wyjazd-notatnik-iphone", "ksiegowa-vat-desktop"] });
assert.deepEqual(byIds.map((o) => o.id), ["wyjazd-notatnik-iphone", "ksiegowa-vat-desktop"]);

console.log(`tester-pick: OK (${osoby.length} osób, 20 losowań, filtry area i ids)`);
