'use strict';
// [EN] Czas procesora TEGO procesu (ms) — testy „ma liczyć się szybko” nie czerwienieją od cudzej pracy
//      (równoległy npm test, Playwright, emulator); zegar ścienny liczył też czekanie na procesor.
module.exports = function cpuMs(fn) {
    const c0 = process.cpuUsage();
    fn();
    const d = process.cpuUsage(c0);
    return Math.round((d.user + d.system) / 1000);
};
