// Worker pdf.js z łatkami dla starszego Safari (js/pdfjs-polyfills.js) — łatki muszą wejść PRZED workerem.
// Importy statyczne (nie await import): worker pdf.js musi nasłuchiwać od razu, inaczej gubi pierwsze wiadomości.
import "./pdfjs-polyfills.js";
import "../vendor/pdfjs/pdf.worker.min.mjs";
