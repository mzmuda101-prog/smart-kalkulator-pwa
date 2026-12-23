// Recenzja PR 31: „≈” tylko wtedy, gdy ekran ucina cyfry, a zmienna albo „ans” z tysiącami cyfr nie zamraża aplikacji.
// Wzorzec liczony obok, na całych setnych i dziesięciotysięcznych (BigInt), nie silnikiem aplikacji.
const { api } = require('./_bootstrap.js');

let bad = 0, n = 0;
function check(name, got, want) {
  n++;
  if (got === want) return;
  if (++bad <= 20) console.log(`❌ ${name}: jest „${String(got).slice(0, 80)}”, ma być „${String(want).slice(0, 80)}”`);
}
const flat = (t) => String(t).replace(/[\s\u00a0\u202f]/g, '').replace(/−/g, '-');
function shown(expr) {
  const r = api.evalCalcExpression(expr, { preview: true });
  return (r.exact ? '' : '≈') + flat(api.calcEqualsExprText(r));
}
/** v / 10^places jako tekst z przecinkiem, bez zer na końcu */
function dec(v, places) {
  const s = String(v < 0n ? -v : v).padStart(places + 1, '0'), d = s.slice(-places).replace(/0+$/, '');
  return (v < 0n ? '-' : '') + s.slice(0, -places) + (d ? ',' + d : '');
}

// ── 1. ceny: wynik ma najwyżej 4 miejsca, więc „≈” nie ma prawa się pojawić ──
let seed = 31;
const rnd = (a, b) => { seed = (seed * 48271) % 2147483647; return a + (seed % (b - a + 1)); };
const price = () => { const c = rnd(100, 999999); return { t: `${Math.floor(c / 100)},${String(c % 100).padStart(2, '0')}`, c: BigInt(c) }; };
for (let i = 0; i < 600; i++) {
  const a = price(), b = price(), p = rnd(1, 99), w = rnd(10, 99999);
  check(`${a.t}-${b.t}`, shown(`${a.t}-${b.t}`), dec(a.c - b.c, 2));
  check(`10000-${a.t}`, shown(`10000-${a.t}`), dec(1000000n - a.c, 2));
  check(`${a.t}-${p}%`, shown(`${a.t}-${p}%`), dec(a.c * BigInt(100 - p), 4));
  check(`${w}-${p}%`, shown(`${w}-${p}%`), dec(BigInt(w) * BigInt(100 - p), 2));
}
for (const [e, want] of [
  ['6285,18-6058,98', '226,2'], ['404-99%', '4,04'], ['0,1+0,2', '0,3'], ['100/3*3', '100'],
  // w drugą stronę: ekran ucina, więc „≈” ma być
  ['8842355,14115387', '≈8842355,141154'], ['1/3', '≈0,333333'], ['0,1234567', '≈0,123457'], ['10^20/3', '≈33333333333333333333,333333'],
  // mod: dobra reszta albo żadna
  ['72132841270038334102 mod 293', '123'], ['2^100 mod 7', '2'], ['-7 mod 3', '2'], ['7,5 mod 2', '1,5'], ['621 mod 1,8', '0'], ['6^13 mod 41,2', '12,8'], ['10^20,5 mod 7', 'null'],
  // twarda spacja z własnego wyniku przed „/”
  ['2\u00a0210\u00a0709/52', '≈42513,634615'], ['2\u00a0210\u00a0708/4', '552677'], ['3 1/2', '3,5'],
]) check(e, shown(e), want);

// ── długie działanie z małymi liczbami to zwykła droga (runda 2: 40 cen w zł dawało „Liczba za duża”, a „razem” 5,00 zł) ──
const money = (v) => { const s = String(v < 0n ? -v : v).padStart(3, '0'); return (v < 0n ? '-' : '') + s.slice(0, -2) + ',' + s.slice(-2) + 'zł'; };
for (const len of [150, 190, 210, 240, 400, 1000, 2000]) {
  /** składniki aż do len znaków; part() → [tekst, wartość] */
  const chain = (part, sep = ' + ') => { let e = '', v = 0n; while (e.length < len) { const [t, x] = part(); e += (e ? sep : '') + t; v += BigInt(x); } return [e, v]; };
  let [e, v] = chain(() => { const p = price(); return [p.t + ' zł', p.c]; });
  const eq = (what, expr, want) => check(`${what}, ${len} znaków`, shown(expr), want);
  eq('ceny w zł', e, money(v));
  eq('ceny razy 3', `(${e}) * 3`, money(v * 3n));
  const note = api.evalNotepadLines(`${e}\nchleb: 5 zł\nrazem`);
  check(`notatnik, linia cen, ${len} znaków`, flat(note[0].text), money(v));
  check(`notatnik, razem, ${len} znaków`, flat(note[2].text), money(v + 500n));
  [e, v] = chain(() => { const p = price(); return [p.t, p.c]; }, '+');
  eq('liczby', e, dec(v, 2));
  eq('zł na końcu', `${e} zł`, money(v));
  eq('rabat 15%', `(${e})-15%`, dec(v * 85n, 4));
  [e, v] = chain(() => { const n = rnd(1, 99); return [`sqrt(${n * n})`, n]; });
  eq('pierwiastki', e, String(v));
  [e, v] = chain(() => { const n = rnd(1, 30); return [`${n} km`, n * 1000]; });
  eq('jednostki', `${e} na m`, String(v) + 'm');
  [e, v] = chain(() => { const h = rnd(1, 9), m = rnd(1, 59); return [`${h} h ${m} min`, h * 60 + m]; });
  eq('czas', `${e} na min`, String(v) + 'min');
  [e, v] = chain(() => { const n = rnd(1, 9); return [`${n} dni`, n]; }, ' '); // „2 dni 5 dni …”: kilku „+” przy dacie parser nie składa
  const day = new Date(Date.UTC(2026, 2, 1 + Number(v)));
  // sam dzień: po zmianie czasu parser dopisuje jeszcze „01:00” (na main też)
  check(`data, ${len} znaków`, String(api.evalCalcExpression(`01.03.2026 + ${e}`, { preview: true }).text).split(/\s/)[0],
    [day.getUTCDate(), day.getUTCMonth() + 1, day.getUTCFullYear()].join('.'));
  // zmienne w notatniku: ceny z nazw
  const names = ['chleb', 'masło', 'ser', 'kawa'], ps = names.map(price);
  [e, v] = chain(() => { const i = rnd(0, 3); return ['@' + names[i], ps[i].c]; });
  const vars = api.evalNotepadLines(names.map((nm, i) => `${nm}: ${ps[i].t} zł`).join('\n') + `\n---\n${e}\nrazem`);
  check(`notatnik, zmienne, ${len} znaków`, flat(vars[5].text) + ' ' + flat(vars[6].text), money(v) + ' ' + money(v));
}
// linia z błędem nie wypada z „razem” po cichu
const miss = api.evalNotepadLines('10 zł\n1/0\n5 zł\nrazem');
check('razem ostrzega o linii z błędem', JSON.stringify(miss[3].sumSkipped), '[2]');
check('pasek Łącznie ostrzega o linii z błędem', JSON.stringify(api.summarizeNotepad(miss).skipped), '[2]');

// ── 2. tysiące cyfr ze zmiennej i z „ans”; przed poprawką 1000! 2,6 s, 9^8192 23,5 s ──
const LIMIT_MS = 500; // cel 100 ms na Macu, zapas na wolną maszynę CI
function timed(name, fn) {
  const t = performance.now(), out = fn(), ms = performance.now() - t;
  n++;
  if (ms > LIMIT_MS) { bad++; console.log(`❌ ${name}: ${Math.round(ms)} ms, ma być do ${LIMIT_MS}`); }
  return out;
}
const fact = (k) => { let f = 1n; for (let i = 2n; i <= k; i++) f *= i; return f; };
const third = (v) => { const q = v / 3n, r = v % 3n; return (r ? '≈' : '') + q + (r === 0n ? '' : r === 1n ? ',333333' : ',666667'); };
api.evalNotepadLines('a: 12\n@a + 1');
for (const [src, v] of [['2^1000', 2n ** 1000n], ['1000!', fact(1000n)], ['7^3000', 7n ** 3000n], ['9^8192', 9n ** 8192n]]) {
  const got = timed(`notatka z ${src}`, () => api.evalNotepadLines(`masa: ${src}\n@masa + 1\n@masa / 3\n7000+7`)).map((l) => flat(l.text));
  [v, v + 1n].forEach((w, i) => check(`notatka ${src}, linia ${i + 1}`, got[i], String(w)));
  check(`notatka ${src}, linia 3`, got[2], third(v));
  check(`notatka ${src}, linia 4`, got[3], '7007');
  api.state.calc.ans = String(v);
  check(`ans+1 po ${src}`, timed(`ans+1 po ${src}`, () => shown('ans+1')), String(v + 1n));
  check(`ans mod 293 po ${src}`, shown('ans mod 293'), String(v % 293n));
}
const total = (t) => api.summarizeNotepad(api.evalNotepadLines(t)).text;
check('pasek Łącznie: 1000! krótko', total('masa: 1000!\n@masa'), '≈ 8,047745 · 10²⁵⁶⁷');
check('pasek Łącznie: 18 cyfr w całości', flat(total('123456789012345678\n10')), '123456789012345688');
timed('wklejony wynik 1000! z odstępami', () => check('wklejony wynik + 1', flat(api.evalNotepadLines(`${flat(fact(1000n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')} + 1`)[0].text), String(fact(1000n) + 1n)));
// obok wielkiej liczby jest coś poza + − × ÷: uczciwy brak liczby, też od razu
const odd = timed('9^8192 z pierwiastkiem, procentem i walutą', () => api.evalNotepadLines('masa: 9^8192\nsqrt(@masa)\n@masa - 10%\n@masa zł\n5+5'));
odd.slice(1, 4).forEach((l, i) => check(`9^8192, linia ${i + 2}`, l.text, 'Liczba za duża'));
check('linia pod spodem dalej liczy', odd[4].text, '10');

console.log(bad ? `duze-liczby: ${bad} z ${n} źle` : `✅ duze-liczby: ${n} sprawdzeń`);
process.exit(bad ? 1 : 0);
