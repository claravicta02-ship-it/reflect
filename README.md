# Reflect

A small personal app for iPad: money, diary and investments in one place.

- **Money:** import screenshots from BCA, OCBC or Jago. The text is read on the device, transactions are suggested with categories, and you review them before saving. It learns from your corrections.
- **Diary:** daily entries with mood, reflection questions and tags.
- **Investments:** monthly values for Stockbit, Gotrade, Pluang, Binance, MEXC and others.

## Privacy

This repository only holds the app's code. Everything you enter is stored in your browser's storage (IndexedDB) on your own device and is never uploaded. Screenshots are read on the device with [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0, bundled in `vendor/tesseract`).

## Install

Open the GitHub Pages link in Safari on the iPad, tap Share, then **Add to Home Screen**. Always open Reflect from that icon.

## Development

Plain HTML, CSS and JavaScript modules with no build step. Serve the folder with any static server, e.g. `python3 -m http.server`.
