# tally-xlsx

[![CI](https://github.com/Hriday2406/tally-xlsx/actions/workflows/ci.yml/badge.svg)](https://github.com/Hriday2406/tally-xlsx/actions/workflows/ci.yml)

Turns raw Tally ledger exports into formatted Excel audit workpapers, entirely in the browser.

**Live:** [tally-xlsx.hriday.dev](https://tally-xlsx.hriday.dev/)

I built it in two weeks for a chartered-accountant friend, who has used it heavily since.

## What it does

**Single ledger.** Drop a Tally ASCII (`.txt`) or HTML export, fill in the company, audit period and ledger name, preview the rows and download an `.xlsx` workpaper with Date, Particulars, Voucher Type, Voucher No., Narration, amount and TDS columns.

**Consolidation.** Drop several ledgers (`.txt`, `.html`, `.htm`, `.xls`, `.xlsx`) and get one workpaper with a Ledger Name column and Debit, Credit, Closing and Balance columns.

Every workpaper comes out ready to file:

- a `SUBTOTAL(9, …)` row above the data, so totals follow Excel's filters, plus `SUM` grand totals
- accounting number format, `dd-mmm-yy` dates, Calibri 11 and dark-blue headers
- dates normalised to UTC, so they don't shift by a day across time zones

## Nothing leaves your browser

There is no backend. Files are decoded with `TextDecoder` (Tally's UTF-16 exports with BOM, and UTF-8 in consolidation mode), parsed in the page, and the workbook is generated with ExcelJS before download. Ledger data never touches a server.

## Stack

React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · shadcn/ui · ExcelJS (writing) · SheetJS (reading `.xls`/`.xlsx`)

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run lint     # ESLint
npm run build    # type-check and production build
```

## Layout

```
src/
├── lib/parsers/        # decode + Tally ASCII, HTML and XLS parsers
├── lib/excel/          # single-ledger workbook generator
├── lib/consolidation/  # multi-ledger parse and workbook generator
└── components/         # upload, preview, workpaper fields, consolidation tab
```
