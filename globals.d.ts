// Deklaracje dla `npm run check` (TypeScript sprawdza JS, nic nie trafia do apki).
// shortcut: moduły dzielą się przez window.* i biblioteki z <script> bez typów, więc są `any`;
// gdy jakiś moduł dostanie typy, dopisz go tu konkretnie.
interface Window { [key: string]: any }
declare var XLSX: any;
declare var Decimal: any; // js/vendor/decimal.js (w Node: pakiet decimal.js)
declare var JSZip: any;
declare var LanguageModel: any;
/** W Node moduły dociągają się przez require(); w przeglądarce go nie ma (stąd `typeof require === 'function'`). */
declare function require(id: string): any;
/** Safari na iPhonie: apka otwarta z ekranu początkowego. */
interface Navigator { standalone?: boolean }
/* Zdarzenia service workera (sw.js); biblioteka DOM ich nie ma, a biblioteka WebWorker kłóci się z DOM. */
interface ExtendableEvent extends Event { waitUntil(promise: Promise<unknown>): void }
interface ExtendableMessageEvent extends MessageEvent { waitUntil(promise: Promise<unknown>): void }
interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  respondWith(response: Response | Promise<Response>): void;
}
