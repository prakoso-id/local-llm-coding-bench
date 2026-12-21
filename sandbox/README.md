# Expense Ledger Sandbox (OpenCode Local Benchmark)

Mini TypeScript project (zero external dependencies, Node 24 native TS) designed to benchmark **OpenCode** with **PolyStrata** (`ThinkingCap-Qwen4-35B-A3B` vs `Qwen4-35B-A3B Base`).

```bash
npm test
```

## 4 Skenario Uji OpenCode (Copy-Paste Langsung)

### Skenario 1 — Eksplorasi Codebase (Read-Only)
> Pelajari struktur proyek ini. Tanpa mengubah file apa pun dulu, jelaskan alur utama dari HTTP server sampai storage/report, lalu sebutkan 2–3 potensi bug atau technical debt terbesar yang kamu temukan beserta nama file dan nomor barisnya.

### Skenario 2 — Debugging Bug Nyata
> User melaporkan 2 bug:
> 1. Saat memanggil `ledger.query({ from: "2026-12-01", to: "2026-12-10" })`, transaksi tepat pada tanggal `"2026-12-10"` hilang tidak ikut muncul, dan filter `tag` sensitif huruf besar/kecil.
> 2. Saat budget kategori diset ke `0` (`setBudget("other", 0)`), `utilizationPct` di `getMonthlySummary` menjadi `NaN` atau `Infinity`.
>
> Cari root cause-nya, perbaiki, lalu tambahkan unit test untuk kedua kasus tersebut dan pastikan `npm test` lulus 100%.

### Skenario 3 — Tambah Fitur Lintas File + Test
> Tambahkan endpoint `GET /report/:month` di `src/server.ts` yang mendukung query `?format=markdown|csv&anomalies=true&currency=IDR` menggunakan `generateDetailedReport`. Tambahkan juga test HTTP end-to-end di `tests/server.test.ts` lalu jalankan `npm test` sampai semua lulus.

### Skenario 4 — Refactor File Monolitik
> Refactor `src/report.ts` untuk memecah fungsi besar `generateDetailedReport` menjadi beberapa fungsi helper terpisah yang bersih (formatters, anomaly detector, CSV renderer, Markdown renderer) tanpa mengubah output-nya. Pastikan semua `npm test` tetap lulus.

---
*Reset antar pengujian model:*
```bash
git reset --hard HEAD && git clean -fd
```
