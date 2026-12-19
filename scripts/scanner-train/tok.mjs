// @ts-check
// Tokeny po normalizacji (jak miara CER): stdin JSON [string] -> stdout JSON [[token]]. Dla diagnoza.py.
import fs from 'node:fs';
import { tokens } from '../scanner-dataset/score.mjs';
console.log(JSON.stringify(JSON.parse(fs.readFileSync(0, 'utf8')).map((/** @type {string} */ s) => tokens(s))));
