# Benchmark results

2026-12-14: AMD Ryzen 9 7900X3D 12-Core Processor (24 threads), Node v24.12.0, Chromium 159.0.8154.58. Generated text-heavy site: 514 keys, / and /news/a15 measured, the server rendering /news/a15 (bench/README.md). Medians of 3.

## A page in the browser (4G-like: 70 ms, 9 Mbit/s)

| languages | app | page | JS over the wire (br) | JS unpacked | catalog requests | hydrated | script CPU |
|---|---|---|---|---|---|---|---|
| – | plain | en / | 77.0 KB | 227.6 KB | – | 229.9 ms | 5.4 ms |
| – | plain | en /news/a15 | 66.8 KB | 201.9 KB | – | 228.7 ms | 5.6 ms |
| 6 | nuxt-i18n | en / | 226.7 KB | 294.6 KB | 1 (132.4 KB) | 459 ms | 8.3 ms |
| 6 | nuxt-i18n | en /news/a15 | 223.4 KB | 289.0 KB | 1 (132.4 KB) | 461.8 ms | 8 ms |
| 6 | nuxt-i18n | pt / | 303.6 KB | 294.6 KB | 1 (209.3 KB) | 529.4 ms | 8 ms |
| 6 | nuxt-i18n | pt /news/a15 | 300.2 KB | 289.0 KB | 1 (209.3 KB) | 532.2 ms | 8.3 ms |
| 6 | wordbake | en / | 81.9 KB | 244.7 KB | – | 240.2 ms | 6.1 ms |
| 6 | wordbake | en /news/a15 | 71.6 KB | 217.3 KB | – | 233.9 ms | 6 ms |
| 6 | wordbake | pt / | 93.5 KB | 265.6 KB | – | 248.7 ms | 6.3 ms |
| 6 | wordbake | pt /news/a15 | 75.5 KB | 224.6 KB | – | 246.9 ms | 5.9 ms |
| 24 | nuxt-i18n | en / | 227.1 KB | 297.6 KB | 1 (132.4 KB) | 458.3 ms | 8.5 ms |
| 24 | nuxt-i18n | en /news/a15 | 223.8 KB | 291.9 KB | 1 (132.4 KB) | 465 ms | 8.3 ms |
| 24 | nuxt-i18n | lt / | 304.0 KB | 297.6 KB | 1 (209.3 KB) | 534.2 ms | 8.6 ms |
| 24 | nuxt-i18n | lt /news/a15 | 300.6 KB | 291.9 KB | 1 (209.3 KB) | 532.7 ms | 8.2 ms |
| 24 | wordbake | en / | 82.1 KB | 245.6 KB | – | 242.8 ms | 6.3 ms |
| 24 | wordbake | en /news/a15 | 71.7 KB | 218.2 KB | – | 232 ms | 5.9 ms |
| 24 | wordbake | lt / | 93.7 KB | 266.6 KB | – | 244.7 ms | 6.4 ms |
| 24 | wordbake | lt /news/a15 | 75.6 KB | 225.5 KB | – | 246.2 ms | 5.9 ms |

## The server

| languages | app | CPU per render (first / last language) | JS heap after GC | build | client files (all, with .br) | client JS |
|---|---|---|---|---|---|---|
| – | plain | 0.72 ms | 14.4 MB | 3 s | 0.6 MB | 0.3 MB (35 files) |
| 6 | nuxt-i18n | 1.08 ms / 1.05 ms | 18.3 MB | 3.7 s | 0.5 MB | 0.3 MB (35 files) |
| 6 | wordbake | 0.72 ms / 0.77 ms | 14.8 MB | 3.5 s | 3.1 MB | 1.7 MB (196 files) |
| 24 | nuxt-i18n | 1.18 ms / 1.18 ms | 18.4 MB | 3.7 s | 0.5 MB | 0.3 MB (35 files) |
| 24 | wordbake | 0.73 ms / 0.78 ms | 17.9 MB | 5.1 s | 11.9 MB | 6.5 MB (772 files) |
