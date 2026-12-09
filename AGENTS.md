# People HR dashboard

This is the MJTD HR presale demo. It uses React, TypeScript, Vite, Tailwind CSS, shadcn/ui, and Recharts. The README describes the workbook requirements and the demo scope.

## Run and verify

Run these from the project root. On Windows PowerShell, use `npm.cmd`. Elsewhere, use `npm`.

| Task | Command |
| --- | --- |
| Install dependencies | `npm.cmd install` |
| Run locally | `npm.cmd run dev` |
| Check TypeScript | `npm.cmd run typecheck` |
| Build for production | `npm.cmd run build` |
| Run browser tests | `npm.cmd test` |

Vite defaults to `http://127.0.0.1:5173`. Playwright uses installed Google Chrome on Windows and accepts `CHROME_PATH` to override the executable. For focused workflow checks, run `npm.cmd test -- --grep "test name"`.

## Where to make changes

- Define destinations in `src/navigation.ts` and use them in `src/components/AppSidebar.tsx`. `src/App.tsx` handles hash routing, the breadcrumb, and global search. The Dashboard opens at `#/overview`.
- Keep shared demo data in `src/data.ts` and persistent updates in `src/store.tsx`. Preserve existing browser data stored under `people-hr-dashboard-v1`.
- Before creating a UI component, check `src/components/ui/` for a suitable shadcn/ui component and reuse it. If it is missing locally, add it from shadcn/ui when available. Build a custom component only when shadcn/ui has no suitable component. Reuse established controls from `src/components/ui.tsx` where they fit.
- Use the searchable shadcn/ui `Combobox` from `src/components/ui/combobox.tsx` for all app dropdowns. Search by the option's display name and include identifiers such as employee ID where useful.
- Use the shared shadcn-based `DatePicker` and `TimePicker` from `src/components/ui/date-time-picker.tsx` for date and time fields.
- Use `src/components/pagination.tsx` for lists. Reset to the first page when filters change and base totals and exports on all matching records.
- Keep the left sidebar and the mobile app’s green theme and Manrope font. Use concise copy and check layout changes at desktop and mobile widths.

## Demo conventions

- Use fictional HR records. Treat `DRG Internal Form.xlsx` as a source for product requirements and mark any unconfirmed business rules as demo assumptions.
- The Dashboard heading uses the current local date. The attendance fixture uses `DEMO_DATE` in `src/data.ts`. Keep the snapshot date consistent across registers and exports.
- Preserve the organization report hierarchy of Department → Team → Section → Position → Employee. Keep Org chart as the default view and support printing the full selected department from either view.
