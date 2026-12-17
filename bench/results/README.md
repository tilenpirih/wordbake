# Benchmark results

2026-12-17: AMD Ryzen 9 7900X3D 12-Core Processor (24 threads), Node v24.12.0, Chromium 159.0.8154.58. Generated app: 864 keys, / and /p3 measured, the server rendering / (bench/README.md). Medians of 3.

## A page in the browser (4G-like: 70 ms, 9 Mbit/s)

| languages | app | page | JS over the wire (br) | JS unpacked | catalog requests | hydrated | script CPU |
|---|---|---|---|---|---|---|---|
| – | plain | en / | 83.3 KB | 253.5 KB | – | 234.7 ms | 5.6 ms |
| – | plain | en /p3 | 83.3 KB | 253.5 KB | – | 237.9 ms | 5.8 ms |
| 2 | nuxt-i18n | en / | 188.7 KB | 360.8 KB | 1 (76.5 KB) | 417.6 ms | 7.7 ms |
| 2 | nuxt-i18n | en /p3 | 188.7 KB | 360.8 KB | 1 (76.5 KB) | 411.7 ms | 8.3 ms |
| 2 | nuxt-i18n | de / | 208.9 KB | 360.8 KB | 1 (96.6 KB) | 435.5 ms | 7.9 ms |
| 2 | nuxt-i18n | de /p3 | 208.9 KB | 360.8 KB | 1 (96.6 KB) | 438.7 ms | 8 ms |
| 2 | nuxt-i18n-micro | en / | 111.3 KB | 345.3 KB | 2 (3.6 KB) | 267.3 ms | 7.6 ms |
| 2 | nuxt-i18n-micro | en /p3 | 111.7 KB | 345.3 KB | 2 (4.0 KB) | 275.7 ms | 9.1 ms |
| 2 | nuxt-i18n-micro | de / | 114.8 KB | 345.3 KB | 2 (7.1 KB) | 272.9 ms | 7.5 ms |
| 2 | nuxt-i18n-micro | de /p3 | 115.8 KB | 345.3 KB | 2 (8.0 KB) | 274.3 ms | 8 ms |
| 2 | wordbake | en / | 90.3 KB | 278.2 KB | – | 238.8 ms | 6 ms |
| 2 | wordbake | en /p3 | 90.3 KB | 278.2 KB | – | 238.5 ms | 6.3 ms |
| 2 | wordbake | de / | 102.9 KB | 298.4 KB | – | 245.3 ms | 6.3 ms |
| 2 | wordbake | de /p3 | 102.9 KB | 298.4 KB | – | 247.7 ms | 6.1 ms |
| 6 | nuxt-i18n | en / | 188.8 KB | 361.5 KB | 1 (76.5 KB) | 417.9 ms | 8.6 ms |
| 6 | nuxt-i18n | en /p3 | 188.8 KB | 361.5 KB | 1 (76.5 KB) | 418.8 ms | 8.7 ms |
| 6 | nuxt-i18n | pt / | 208.9 KB | 361.5 KB | 1 (96.6 KB) | 435.5 ms | 8.8 ms |
| 6 | nuxt-i18n | pt /p3 | 208.9 KB | 361.5 KB | 1 (96.6 KB) | 436.2 ms | 8.4 ms |
| 6 | nuxt-i18n-micro | en / | 111.4 KB | 345.5 KB | 2 (3.6 KB) | 270.9 ms | 7.4 ms |
| 6 | nuxt-i18n-micro | en /p3 | 111.8 KB | 345.5 KB | 2 (4.0 KB) | 272.8 ms | 8.2 ms |
| 6 | nuxt-i18n-micro | pt / | 114.9 KB | 345.5 KB | 2 (7.1 KB) | 271.1 ms | 8 ms |
| 6 | nuxt-i18n-micro | pt /p3 | 115.8 KB | 345.5 KB | 2 (8.0 KB) | 272.4 ms | 8.4 ms |
| 6 | wordbake | en / | 90.3 KB | 278.4 KB | – | 236.6 ms | 6.1 ms |
| 6 | wordbake | en /p3 | 90.3 KB | 278.4 KB | – | 238.9 ms | 6.3 ms |
| 6 | wordbake | pt / | 102.9 KB | 298.6 KB | – | 242.3 ms | 6.3 ms |
| 6 | wordbake | pt /p3 | 102.9 KB | 298.6 KB | – | 246.8 ms | 6.5 ms |
| 12 | nuxt-i18n | en / | 189.0 KB | 362.5 KB | 1 (76.5 KB) | 419.7 ms | 8.2 ms |
| 12 | nuxt-i18n | en /p3 | 189.0 KB | 362.5 KB | 1 (76.5 KB) | 417.5 ms | 8.4 ms |
| 12 | nuxt-i18n | hr / | 209.2 KB | 362.5 KB | 1 (96.6 KB) | 433.6 ms | 8.2 ms |
| 12 | nuxt-i18n | hr /p3 | 209.2 KB | 362.5 KB | 1 (96.6 KB) | 435.8 ms | 8.5 ms |
| 12 | nuxt-i18n-micro | en / | 111.4 KB | 345.8 KB | 2 (3.6 KB) | 266.1 ms | 8.1 ms |
| 12 | nuxt-i18n-micro | en /p3 | 111.8 KB | 345.8 KB | 2 (4.0 KB) | 271.2 ms | 8.4 ms |
| 12 | nuxt-i18n-micro | hr / | 115.0 KB | 345.8 KB | 2 (7.1 KB) | 271.2 ms | 7.8 ms |
| 12 | nuxt-i18n-micro | hr /p3 | 115.9 KB | 345.8 KB | 2 (8.0 KB) | 272.2 ms | 8.6 ms |
| 12 | wordbake | en / | 90.4 KB | 278.7 KB | – | 246.6 ms | 6.3 ms |
| 12 | wordbake | en /p3 | 90.4 KB | 278.7 KB | – | 248.3 ms | 6.5 ms |
| 12 | wordbake | hr / | 103.0 KB | 298.9 KB | – | 241.2 ms | 6.2 ms |
| 12 | wordbake | hr /p3 | 103.0 KB | 298.9 KB | – | 244.8 ms | 6.3 ms |
| 24 | nuxt-i18n | en / | 189.3 KB | 364.4 KB | 1 (76.5 KB) | 417.1 ms | 8.1 ms |
| 24 | nuxt-i18n | en /p3 | 189.3 KB | 364.4 KB | 1 (76.5 KB) | 414.4 ms | 8 ms |
| 24 | nuxt-i18n | lt / | 209.4 KB | 364.4 KB | 1 (96.6 KB) | 435.4 ms | 8 ms |
| 24 | nuxt-i18n | lt /p3 | 209.4 KB | 364.4 KB | 1 (96.6 KB) | 429.9 ms | 8.1 ms |
| 24 | nuxt-i18n-micro | en / | 111.5 KB | 346.4 KB | 2 (3.6 KB) | 265.3 ms | 7.5 ms |
| 24 | nuxt-i18n-micro | en /p3 | 111.9 KB | 346.4 KB | 2 (4.0 KB) | 270.5 ms | 8.3 ms |
| 24 | nuxt-i18n-micro | lt / | 115.1 KB | 346.4 KB | 2 (7.1 KB) | 271.8 ms | 7.7 ms |
| 24 | nuxt-i18n-micro | lt /p3 | 116.0 KB | 346.4 KB | 2 (8.0 KB) | 271.2 ms | 7.6 ms |
| 24 | wordbake | en / | 90.5 KB | 279.3 KB | – | 237.6 ms | 6.3 ms |
| 24 | wordbake | en /p3 | 90.5 KB | 279.3 KB | – | 239.8 ms | 6.2 ms |
| 24 | wordbake | lt / | 103.0 KB | 299.5 KB | – | 242.4 ms | 6.3 ms |
| 24 | wordbake | lt /p3 | 103.0 KB | 299.5 KB | – | 248.4 ms | 6.2 ms |

## The server

| languages | app | CPU per render (first / last language) | JS heap after GC | build | client files (all, with .br) | client JS |
|---|---|---|---|---|---|---|
| – | plain | 0.72 ms | 14.3 MB | 2.9 s | 0.4 MB | 0.3 MB (15 files) |
| 2 | nuxt-i18n | 1.35 ms / 1.33 ms | 18.2 MB | 3.5 s | 0.6 MB | 0.4 MB (15 files) |
| 2 | nuxt-i18n-micro | 1 ms / 0.97 ms | 16.0 MB | 3.7 s | 0.9 MB | 0.3 MB (16 files) |
| 2 | wordbake | 0.85 ms / 0.8 ms | 16.1 MB | 3.3 s | 0.7 MB | 0.4 MB (29 files) |
| 6 | nuxt-i18n | 1.42 ms / 1.35 ms | 18.4 MB | 3.8 s | 0.6 MB | 0.4 MB (15 files) |
| 6 | nuxt-i18n-micro | 1.07 ms / 1 ms | 16.1 MB | 4 s | 1.7 MB | 0.3 MB (16 files) |
| 6 | wordbake | 0.8 ms / 0.82 ms | 17.0 MB | 3.3 s | 1.4 MB | 0.8 MB (77 files) |
| 12 | nuxt-i18n | 1.43 ms / 1.42 ms | 18.2 MB | 3.7 s | 0.6 MB | 0.4 MB (15 files) |
| 12 | nuxt-i18n-micro | 1.05 ms / 1.02 ms | 16.3 MB | 4.6 s | 2.9 MB | 0.3 MB (16 files) |
| 12 | wordbake | 0.8 ms / 0.87 ms | 17.9 MB | 3.4 s | 2.5 MB | 1.5 MB (149 files) |
| 24 | nuxt-i18n | 1.58 ms / 1.55 ms | 18.5 MB | 3.7 s | 0.6 MB | 0.4 MB (15 files) |
| 24 | nuxt-i18n-micro | 1.07 ms / 1.02 ms | 18.1 MB | 5.7 s | 5.3 MB | 0.3 MB (16 files) |
| 24 | wordbake | 0.8 ms / 0.83 ms | 19.1 MB | 3.9 s | 4.7 MB | 2.8 MB (293 files) |
