# Sample Tally exports

Synthetic files for trying tally-xlsx. The company (Acme Widgets Pvt. Ltd.), the ledgers, the parties and every amount are invented, and none of it comes from a real client.

| File | Use it in | What it is |
|---|---|---|
| `legal-professional-expenses.txt` | Single Ledger | Tally ASCII (comma-delimited) export of a *Legal & Professional Expenses* columnar register, UTF-16 with BOM, as Tally writes it. 12 vouchers for FY 2025-26, including TDS under 194-J, a year-end provision and a reversal. |
| `legal-professional-expenses.html` | Single Ledger | The same register as a Tally HTML export, UTF-16 with BOM. The audit period is filled in for you from the report header. |
| `consolidation/Audit Fees.xlsx` | Consolidation | Ledger account export, 4 vouchers |
| `consolidation/Bank Charges.xlsx` | Consolidation | Ledger account export, 6 vouchers, including one credit |
| `consolidation/Office Rent.xls` | Consolidation | Ledger account export in the older `.xls` format, 5 vouchers, including one credit |

## Try it

1. Open [tally-xlsx.hriday.dev](https://tally-xlsx.hriday.dev/) or run the app locally.
2. **Single Ledger:** drop `legal-professional-expenses.txt` or `.html`, type a company name, check the preview and click **Download Excel**. Both files give the same workpaper: 12 rows, ₹2,87,750 of expenses and ₹28,350 of TDS.
3. **Consolidation:** switch tabs and drop all three files in `consolidation/` at once. The ledger name comes from each file name, and you can rename it in the list. The workpaper has 15 rows, sorted by ledger and then by date, with a running balance for each ledger.

## Regenerating

The files are produced by `make-samples.mjs`. After `npm install`, run it from the repo root:

```bash
node samples/make-samples.mjs
```
