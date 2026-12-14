# Benchmark results

2026-12-14: AMD Ryzen 9 7900X3D 12-Core Processor (24 threads), Node v26.7.0, Chromium 159.0.8154.58. Generated app: 864 keys, / and /p3 measured (bench/README.md). Medians of 3.

## A page in the browser (4G-like: 70 ms, 9 Mbit/s)

| languages | app | page | JS over the wire (br) | JS unpacked | catalog requests | hydrated | script CPU |
|---|---|---|---|---|---|---|---|
| – | plain | en / | 83.3 KB | 253.5 KB | – | 231.1 ms | 5.7 ms |
| – | plain | en /p3 | 83.3 KB | 253.5 KB | – | 236.7 ms | 5.6 ms |
| 2 | nuxt-i18n | en / | 188.7 KB | 360.8 KB | 1 (76.5 KB) | 414.2 ms | 8 ms |
| 2 | nuxt-i18n | en /p3 | 188.7 KB | 360.8 KB | 1 (76.5 KB) | 418.6 ms | 8.9 ms |
| 2 | nuxt-i18n | de / | 208.9 KB | 360.8 KB | 1 (96.6 KB) | 434.4 ms | 8.2 ms |
| 2 | nuxt-i18n | de /p3 | 208.9 KB | 360.8 KB | 1 (96.6 KB) | 437.2 ms | 8.2 ms |
| 2 | wordbake | en / | 88.9 KB | 274.2 KB | – | 237 ms | 6.2 ms |
| 2 | wordbake | en /p3 | 88.9 KB | 274.2 KB | – | 240.4 ms | 6.2 ms |
| 2 | wordbake | de / | 101.7 KB | 294.4 KB | – | 243.5 ms | 6.4 ms |
| 2 | wordbake | de /p3 | 101.7 KB | 294.4 KB | – | 244.5 ms | 6.4 ms |
| 6 | nuxt-i18n | en / | 188.8 KB | 361.5 KB | 1 (76.5 KB) | 409 ms | 8 ms |
| 6 | nuxt-i18n | en /p3 | 188.8 KB | 361.5 KB | 1 (76.5 KB) | 418.1 ms | 8.1 ms |
| 6 | nuxt-i18n | pt / | 208.9 KB | 361.5 KB | 1 (96.6 KB) | 432.3 ms | 8.2 ms |
| 6 | nuxt-i18n | pt /p3 | 208.9 KB | 361.5 KB | 1 (96.6 KB) | 436.5 ms | 8.2 ms |
| 6 | wordbake | en / | 88.9 KB | 274.4 KB | – | 235.7 ms | 6.3 ms |
| 6 | wordbake | en /p3 | 88.9 KB | 274.4 KB | – | 238.3 ms | 6.6 ms |
| 6 | wordbake | pt / | 101.6 KB | 294.5 KB | – | 241.3 ms | 6.2 ms |
| 6 | wordbake | pt /p3 | 101.6 KB | 294.5 KB | – | 245.8 ms | 6.1 ms |
| 12 | nuxt-i18n | en / | 189.0 KB | 362.5 KB | 1 (76.5 KB) | 418.1 ms | 8.3 ms |
| 12 | nuxt-i18n | en /p3 | 189.0 KB | 362.5 KB | 1 (76.5 KB) | 418.7 ms | 8.3 ms |
| 12 | nuxt-i18n | hr / | 209.2 KB | 362.5 KB | 1 (96.6 KB) | 434.3 ms | 8.5 ms |
| 12 | nuxt-i18n | hr /p3 | 209.2 KB | 362.5 KB | 1 (96.6 KB) | 434.9 ms | 8.3 ms |
| 12 | wordbake | en / | 89.0 KB | 274.6 KB | – | 248.5 ms | 6.3 ms |
| 12 | wordbake | en /p3 | 89.0 KB | 274.6 KB | – | 237.8 ms | 6.2 ms |
| 12 | wordbake | hr / | 101.7 KB | 294.8 KB | – | 241.6 ms | 6 ms |
| 12 | wordbake | hr /p3 | 101.7 KB | 294.8 KB | – | 245.5 ms | 6.3 ms |
| 24 | nuxt-i18n | en / | 189.3 KB | 364.4 KB | 1 (76.5 KB) | 415.1 ms | 8.4 ms |
| 24 | nuxt-i18n | en /p3 | 189.3 KB | 364.4 KB | 1 (76.5 KB) | 421.7 ms | 8.3 ms |
| 24 | nuxt-i18n | lt / | 209.4 KB | 364.4 KB | 1 (96.6 KB) | 435.7 ms | 8.7 ms |
| 24 | nuxt-i18n | lt /p3 | 209.4 KB | 364.4 KB | 1 (96.6 KB) | 433.9 ms | 8.5 ms |
| 24 | wordbake | en / | 89.1 KB | 275.2 KB | – | 242.1 ms | 6.5 ms |
| 24 | wordbake | en /p3 | 89.1 KB | 275.2 KB | – | 237.9 ms | 6.2 ms |
| 24 | wordbake | lt / | 101.7 KB | 295.3 KB | – | 242.7 ms | 6.3 ms |
| 24 | wordbake | lt /p3 | 101.7 KB | 295.3 KB | – | 245.3 ms | 6.3 ms |

## The server

| languages | app | CPU per render (first / last language) | JS heap after GC | build | client files (all, with .br) | client JS |
|---|---|---|---|---|---|---|
| – | plain | 0.68 ms | 14.8 MB | 2.7 s | 0.4 MB | 0.3 MB (15 files) |
| 2 | nuxt-i18n | 1.27 ms / 1.25 ms | 19.6 MB | 3.5 s | 0.6 MB | 0.4 MB (15 files) |
| 2 | wordbake | 0.7 ms / 0.72 ms | 16.0 MB | 3.1 s | 0.6 MB | 0.4 MB (29 files) |
| 6 | nuxt-i18n | 1.23 ms / 1.3 ms | 18.6 MB | 3.5 s | 0.6 MB | 0.4 MB (15 files) |
| 6 | wordbake | 0.72 ms / 0.75 ms | 16.4 MB | 3.1 s | 1.4 MB | 0.8 MB (77 files) |
| 12 | nuxt-i18n | 1.28 ms / 1.33 ms | 19.6 MB | 3.6 s | 0.6 MB | 0.4 MB (15 files) |
| 12 | wordbake | 0.7 ms / 0.75 ms | 17.2 MB | 3.4 s | 2.4 MB | 1.4 MB (149 files) |
| 24 | nuxt-i18n | 1.4 ms / 1.47 ms | 18.5 MB | 3.6 s | 0.6 MB | 0.4 MB (15 files) |
| 24 | wordbake | 0.7 ms / 0.73 ms | 18.5 MB | 3.8 s | 4.6 MB | 2.7 MB (293 files) |
