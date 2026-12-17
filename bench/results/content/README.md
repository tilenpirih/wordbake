# Benchmark results

2026-12-17: AMD Ryzen 9 7900X3D 12-Core Processor (24 threads), Node v24.12.0, Chromium 159.0.8154.58. Generated text-heavy site: 514 keys, / and /news/a15 measured, the server rendering /news/a15 (bench/README.md). Medians of 3.

## A page in the browser (4G-like: 70 ms, 9 Mbit/s)

| languages | app | page | JS over the wire (br) | JS unpacked | catalog requests | hydrated | script CPU |
|---|---|---|---|---|---|---|---|
| – | plain | en / | 77.0 KB | 227.6 KB | – | 226.1 ms | 5.3 ms |
| – | plain | en /news/a15 | 66.8 KB | 201.9 KB | – | 230.9 ms | 5.4 ms |
| 6 | nuxt-i18n | en / | 226.7 KB | 294.6 KB | 1 (132.4 KB) | 460.8 ms | 8.1 ms |
| 6 | nuxt-i18n | en /news/a15 | 223.4 KB | 289.0 KB | 1 (132.4 KB) | 456.9 ms | 7.9 ms |
| 6 | nuxt-i18n | pt / | 303.6 KB | 294.6 KB | 1 (209.3 KB) | 530 ms | 8 ms |
| 6 | nuxt-i18n | pt /news/a15 | 300.2 KB | 289.0 KB | 1 (209.3 KB) | 531.8 ms | 7.9 ms |
| 6 | nuxt-i18n-micro | en / | 91.5 KB | 278.8 KB | 2 (3.4 KB) | 269.6 ms | 8.6 ms |
| 6 | nuxt-i18n-micro | en /news/a15 | 87.3 KB | 273.1 KB | 2 (2.5 KB) | 267.6 ms | 7.8 ms |
| 6 | nuxt-i18n-micro | pt / | 93.9 KB | 278.8 KB | 2 (5.8 KB) | 267.1 ms | 7.8 ms |
| 6 | nuxt-i18n-micro | pt /news/a15 | 88.8 KB | 273.1 KB | 2 (4.1 KB) | 264.2 ms | 7.3 ms |
| 6 | wordbake | en / | 81.9 KB | 244.8 KB | – | 241.2 ms | 6.5 ms |
| 6 | wordbake | en /news/a15 | 71.5 KB | 217.4 KB | – | 235.5 ms | 5.8 ms |
| 6 | wordbake | pt / | 93.6 KB | 265.7 KB | – | 241.3 ms | 6.1 ms |
| 6 | wordbake | pt /news/a15 | 75.5 KB | 224.7 KB | – | 244.5 ms | 5.9 ms |
| 24 | nuxt-i18n | en / | 227.1 KB | 297.6 KB | 1 (132.4 KB) | 461.8 ms | 8 ms |
| 24 | nuxt-i18n | en /news/a15 | 223.8 KB | 291.9 KB | 1 (132.4 KB) | 453.9 ms | 8 ms |
| 24 | nuxt-i18n | lt / | 304.0 KB | 297.6 KB | 1 (209.3 KB) | 529.4 ms | 8.1 ms |
| 24 | nuxt-i18n | lt /news/a15 | 300.6 KB | 291.9 KB | 1 (209.3 KB) | 532.6 ms | 7.8 ms |
| 24 | nuxt-i18n-micro | en / | 91.6 KB | 281.9 KB | 2 (3.4 KB) | 262.9 ms | 8.3 ms |
| 24 | nuxt-i18n-micro | en /news/a15 | 87.4 KB | 276.2 KB | 2 (2.5 KB) | 254.9 ms | 7.3 ms |
| 24 | nuxt-i18n-micro | lt / | 94.0 KB | 281.9 KB | 2 (5.8 KB) | 265.2 ms | 8.4 ms |
| 24 | nuxt-i18n-micro | lt /news/a15 | 88.9 KB | 276.2 KB | 2 (4.1 KB) | 266.2 ms | 7.1 ms |
| 24 | wordbake | en / | 82.2 KB | 245.7 KB | – | 242.5 ms | 6.2 ms |
| 24 | wordbake | en /news/a15 | 71.8 KB | 218.3 KB | – | 238.1 ms | 5.9 ms |
| 24 | wordbake | lt / | 93.8 KB | 266.7 KB | – | 244.4 ms | 6.2 ms |
| 24 | wordbake | lt /news/a15 | 75.8 KB | 225.6 KB | – | 243.4 ms | 5.8 ms |

## The server

| languages | app | CPU per render (first / last language) | JS heap after GC | build | client files (all, with .br) | client JS |
|---|---|---|---|---|---|---|
| – | plain | 0.7 ms | 14.2 MB | 2.8 s | 0.6 MB | 0.3 MB (35 files) |
| 6 | nuxt-i18n | 0.98 ms / 1 ms | 18.3 MB | 3.6 s | 0.5 MB | 0.3 MB (35 files) |
| 6 | nuxt-i18n-micro | 0.93 ms / 0.9 ms | 15.8 MB | 4.6 s | 2.9 MB | 0.3 MB (35 files) |
| 6 | wordbake | 0.73 ms / 0.73 ms | 14.9 MB | 3.4 s | 3.1 MB | 1.7 MB (196 files) |
| 24 | nuxt-i18n | 1.15 ms / 1.15 ms | 18.4 MB | 3.8 s | 0.5 MB | 0.3 MB (35 files) |
| 24 | nuxt-i18n-micro | 0.95 ms / 0.93 ms | 17.2 MB | 8.3 s | 10.5 MB | 0.3 MB (35 files) |
| 24 | wordbake | 0.72 ms / 0.77 ms | 18.0 MB | 5 s | 11.9 MB | 6.5 MB (772 files) |
