# People HR dashboard

React + TypeScript dashboard for the MJTD HR requirements, built with Vite, Tailwind CSS, shadcn/ui sidebar components, Radix dialogs, and Lucide icons. The green theme and bundled Manrope font match the completed `presale-hr-project-01` mobile app.

## Run

```powershell
npm.cmd install
npm.cmd run dev
```

Open the address printed by Vite, normally **http://127.0.0.1:5173**. Use `npm` instead of `npm.cmd` where PowerShell's execution policy is not an issue.

```powershell
npm.cmd run typecheck  # TypeScript validation
npm.cmd run build      # Production output in dist/
npm.cmd run preview    # Serve the production build
npm.cmd test           # Playwright browser workflows
```

Browser tests use installed Google Chrome on Windows. Set `CHROME_PATH` for another installation. On other platforms, install Playwright Chromium with `npx playwright install chromium` or set `CHROME_PATH`.

## Workbook and navigation

`ACE_MJD_HRMS_Requirements for HRMS Modules_20260806.xlsx` is the source for the [item 1–54 verification](artifacts/MJTD-Workbook-Verification.md). It compares the August 2026 checklist with the presale frontend and records where the original implementation or a client decision is still needed.

`DRG Internal Form.xlsx` contains **48 requirements in Sheet1**, with `Module` and `Program Name` columns. It identifies ACE Data Systems Ltd / HRMS Department / Project Name: MJTD. It supplies requirements, not employee records.

The left sidebar groups programs into Organization, Employees, Attendance, Payroll, Performance Management, and Recruitment. Leave and Overtime default to submenus of Attendance. In **System Admin → Site Management → Menu**, select either menu and use **Parent menu** to move it to the top level or back under Attendance. The sidebar supports collapsed navigation and a drawer on smaller screens.

Open **Organization → Organization Chart → Organization Chart Entry** to manage companies, branches, and departments in one tree. Select a row to edit it, create a peer with **Add same level**, or add a child beneath the selected company, branch, department, or team. Company logos and About Company files are saved per company. Existing workspace details become the first company and existing departments remain linked to it. Department codes identify staff assignments throughout the workspace and must be unique. Change an employee’s department from **Employees → Staff basic info** and use Organization Chart Entry to assign a team or section within that department. Changes persist in this browser.

Open **Organization → Organization Chart → Departments** to search the department cards and see their staff counts.

Open **Organization → Organization Report → Organization chart** to see the company card. Expand it to see departments, then expand each card to see the next level. Select a department or **All departments** and choose **Preview** to print or export a report. A single-department preview starts with that department visible. Choose **Tree** for the indented hierarchy. **Print report** includes the full selected scope in either layout. Both views follow **Company → Department → Team → Section → Position → Employee** using the saved structure and demo roster. Employees without an assignment appear in the unassigned team or section of their current department.

**Organization Listing** previews the unit contacts or the staff hierarchy after you apply filters. **Monthly report** requires a payroll month and date range before showing the manpower and workforce activity tables. Staff strength previews use employment dates and recorded department transfers. Organization reports export matching rows in Excel, PDF, and Word with the company name and configured logo. The presale demo defaults to ACE branding. Year End Process and Undo save the selected financial period’s demo status.

| Workbook module | Sidebar group | Included programs |
| --- | --- | --- |
| Organization Management | Organization | Departments, organization chart, monthly manpower report |
| Employee Management Module | Employees | Staff basic info, medical checkups, company assets, training types, contract alerts, employee reports |
| Attendance Management Module | Attendance | Daily attendance, attendance records, shifts, fingerprint attendance, employee attendance requests, attendance reports |
| Attendance Management Module | Attendance → Leave | Leave requests and handovers, approver assignments, leave reports |
| Attendance Management Module | Attendance → Overtime | Overtime requests, plans, approvals, setup, weekly processing, overtime reports |
| Payroll Management Module | Payroll | Payroll process, normal allowances, deductions, bank information, New Year bonus setup/details, tax and payroll reports |
| Performance Management files | Performance Management | Goal plans, officer and HR appraisals, final scores and increments, reports, and appraisal cycles |
| Recruitment files | Recruitment | Staff requisitions and approvals, candidate profiles, two scored interviews, medical screening, onboarding and exit, and reports |

An appraisal case links **Goal & Action Plan Approval**, **Goal Assessment**, **Officer Grading**, **HR Officer Grading**, **Calculation, Increment & Bonus**, and **Salary & Movement History**. Class A starts with goal approval, then collects the employee's self-review and the officer's goal scores. Class B starts with officer grading and keeps its manager and department officer approvals before HR grading. The result and compensation proposal use the case's assessments and the cycle's scoring policy. Published appraisal results and recorded staff movements appear in the history tab with the relevant access permissions.

Under **Scoring policies**, admins can create a template starting with 21 Officer and 17 HR questions, then add, edit, or remove questions before selecting it in **Appraisal cycles**. A cycle retains its template snapshot for all assigned cases. SmartHR uses weights of 40%, 40%, and 20%. Its A, B, and C grade bands start at 85%, 70%, and 55%, with recommended increments of 15%, 10%, and 5% and bonus multipliers of 2.5×, 1.5×, and 1×. Workbook and custom Class B appraisals use 80% Officer and 20% HR. **Performance reports** shows the grade distribution and budget impact.

In **Appraisal cycles**, use **Save and select employees** to set up a new cycle and choose the staff to review. For an existing cycle, open **Appraisal groups → Run cycle**, select the departments and employees, and assign reviewers to start their appraisals together. The group shows each employee's review stage. Use **Add employees** to include additional eligible staff in the same cycle.

**Formula Reference** in the calculation tab shows the cycle's grade thresholds, increment formulas, and bonus formulas. The proposal uses those calculated amounts and accepts remarks for the approver. Published results and approved compensation proposals are stored with the appraisal.

Use **Recruitment → Staff requisitions** to create an FO-HR-03 request and assign its Department and HR officers. Both approvals make the requisition available for applications. Add the applicant in **Candidates**, record each interview's score and outcome in order, then record the medical result. A workspace administrator can open the cleared candidate from **Staff onboarding & exit**. Saving the prefilled employee form links the staff record to the candidate and fills one vacancy. **Recruitment reports** summarizes monthly recruitment, interview conversion, and annual turnover. Configure access to both modules in **System Admin → User Management → Role**.

In **Employees → Staff Information → Staff basic info**, **Add employee** accepts an optional staff number, a position and grade from Code Setup, the initial employment status, and a department, team, and section. A configured position suggests basic pay in whole MMK. Use **Staff status** in the directory filters to find active staff or staff whose employment ended. **Employees → Code Setup → Position** calculates increment times from basic pay, final pay, and the increment amount when increments are enabled.

Open an employee from **Staff basic info** to edit their profile. Changes stay in a draft as you switch tabs, including rows added from **Work Experience** and other record tabs. Choose **Save changes** to apply the draft and send any required requests to HR, or **Cancel** to discard it. **Working Experience Listing** under **Staff Report** covers multiple employees.

**Employees → Staff Movement → Transfer** can record changes to the department, position, and grade together. **Staff Operation → Travel** saves trip dates and purpose. Movement and promotion reports use their specific filters before previewing, and **Staff Report → Service History** previews one employee's recorded assignments and effective dates. Those previews offer branded Excel, PDF, and Word downloads.

**Employees → Staff Report → Contract Alert Report** uses the contract register's seven-day warning. Preview an expiry range, department, staff member or review status before exporting the matching rows.

Repeated rows for Staff Basic Info, Monthly Report, Leave Request, and Payroll Process describe separate requirements for the same program and are consolidated into one destination each. Open **Attendance → Overtime → Overtime setup** for overtime type, period, rate, and shift-hour settings.

Lists and the report catalog use pagination. Search and filter changes return to page one; CSV exports and totals use the full filtered result. Reports can be filtered by category, department, and month, with individual or category exports.

Review an employee’s Free check-in or check-out from **Overview → Pending attendance requests** or **Attendance → Attendance requests**. The demo uses requests assigned to Sarah Chen. Approvals and rejections are saved in this browser. Rejection requires a reason.

In **Attendance → Attendance requests**, HR Admin can use **Add attendance request** to submit a check-in or check-out for an employee. It enters the queue as **Pending** and shows who submitted it. The demo assigns employee requests to Sarah Chen. For her own request, choose another approver. The demo review controls represent Sarah’s account.

Use **Attendance Day End** to process recorded attendance, approved corrections, approved full-day leave, and validated driver Excel rows for a selected department and date or date range. Day End posts the results to the attendance register for reports and subsequent payroll calculations. **Attendance Manual Upload (Driver Excel)** accepts both the legacy split-time `.xls` template and `.xlsx` files. The preview validates the driver identifier, date, punches, and optional shift before saving. In **Attendance Checking**, select a staff member and month, then preview their monthly summary and daily punches. Attendance Board, Daily In-Out Listing, Staff Attendance Sheet, and Finger Print Report require a filtered preview before exporting the matching rows in Excel, PDF, or Word.

In **Settings → Leave**, add leave types, set annual days for **Internship**, **Probation**, and **Permanent**, and configure the carryover limit and expiry for each type. Update an employee's status in **Job Information**. Existing profiles default to Permanent. A blank allowance is unlimited and zero makes the type unavailable to that status. The demo uses calendar years and the employee's current status. Unspent annual days carry into the following year up to the cap. Leave on or before the recurring expiry date uses carried days first. Dates after the cutoff use the annual allowance. The expiry defaults to 31 December. Pending requests reserve days alongside approved requests, and requests that cross years count against each year separately.

The **Half-day rules** tab defaults to a 9:00 AM Yangon cutoff on the requested date for morning leave, a fingerprint check-in on the requested date for afternoon leave, and full-day leave when a recorded check-out occurs by 10:00 AM after check-in. The 10:00 AM interpretation of the workbook's 9/10 wording is configurable. The demo applies these rules to every leave type and uses its attendance records to represent fingerprint punches. **Save** submits the request for review. **Send mail** also opens a draft addressed to the handover person. HR can record the handover person's remark in the request details for the approver to read.

Use **Settings → Attendance** to set the financial year, maintain a holiday calendar, and define shifts. Saved holidays appear on the matching daily attendance snapshot. Employee profiles and shift assignments use the configured shifts, including overnight schedules and explicit 24-hour shifts. The financial year is saved for reference in the demo. Holiday pay, leave deductions, and financial-year reporting rules require business confirmation.

In **Settings → Attendance → Shifts**, create a named shift with start and end times and select its working days in **Shift definitions**. In **Shift assignments**, choose an employee and a saved shift. Changes to a definition apply to employees assigned to it. Older shift definitions default to Monday through Friday, and previously saved custom weeks carry forward until the employee is assigned a named shift. **Attendance → Shift assignments → Manage assignments** opens the employee list directly.

Use **Fingerprint assignments** to link a device’s fingerprint ID to an employee. The fingerprint ID uniqueness rule applies across the demo workspace. In **Approvers**, select a workflow, departments, employee class and reviewers. A class-specific group takes priority over an all-class group for the same department and workflow. In an Overtime group, **Require each reviewer to approve in order** sends a plan and its actual hours through separate passes of the saved order. Pending details show the current step and can prepare an email draft. Earlier approver assignments carry forward as groups.

In **Settings → Attendance → Holidays**, **Upload Excel** previews an `.xlsx` workbook with **Holiday name** and **Date** columns on the first worksheet. Use Excel dates or `YYYY-MM-DD` text. Correct any row errors before importing. Repeated name and date pairs are skipped.

## Demonstration data and scope

Employee names, pay amounts, medical/assets/training records, contracts, and bank references are fictional. Daily attendance represents **18 November 2026**. **Attendance → Attendance records** includes fictional daily history from October through that snapshot. Choose a date range or search by employee to filter the records, and use **Rows per page** to set the page size. **Export Excel** downloads every matching row. Representative submenu screens support browsing, filtering, details, and exports.

Employee records, company asset assignments, medical checkups, training records, contract alerts, leave and overtime requests and decisions, announcements, and settings persist in this browser under `people-hr-dashboard-v1`. The demo tracks one current contract alert per employee. Earlier review decisions from `people-hr-demo-contract-decisions` are imported when the workspace first loads the new contract records. Clearing both keys restores the starting records. Filters, pagination, and bonus preview settings are temporary interface state. The mobile app uses separate demo data.

Manage allowance and deduction types in **Settings → Payroll**, then assign them and their amounts from **Payroll allowances** or **Payroll deductions** in a staff profile’s **Tax Information (Myanmar)** tab. The demo adds these assignments to the monthly allowance and deduction in Job Information. Employees flagged **Not include payroll** are excluded from payroll group selection and the pay registers. **No fingerprint (auto attendance)** and **Overtime information** record staff settings for use when the applicable attendance rules are confirmed.

Manage class types, races, and religions in **Settings → Employee management → Employee catalogs**. Class types are available in **Add employee** and **Job Information**. Race and religion are optional choices in **Edit personal details**. The demo overtime amount uses actual hours × the employee’s current class rate in MMK per hour, rounded to a whole MMK. Classes without a rate show **Not configured**.

In **Settings → Employee management → Configuration**, choose **Staff info 18**, **Staff info 24**, or **Staff info 55** and click **Save changes** to set the Personal details view and editor for all employees. **Discard changes** restores the saved selection. The presets follow the numbered points in the supplied staff information templates. Grouped questions and tables remain one point and use Myanmar field labels. Fixed choices use searchable dropdowns. Switching presets preserves saved values. Choose **Use standard fields** and save to restore the standard view.

In **System Admin → User Management**, open **User** to create a standalone account or link it to a staff record. Use **Assign role** to select memberships and **Data access** to open **Manage Data Access Level**. Choose **All organizations** for workspace-wide staff access. Company and branch selections include their descendants. With no staff selections, the account keeps access to its own staff record. Deleting a linked user removes its sign-in record and preserves the staff record.

Manage Data Access Level also controls staff salary visibility and eligibility to approve leave and overtime within the user's role and staff scope. The demo excludes the selected positions when that user generates payroll. An empty restriction list includes every eligible position. Changes are saved in the browser.

Open **Role → Manage Permission** to set program access. **View** controls sidebar and direct route access. **Update** applies to scoped user-account editing. The other operation flags are recorded as demo configuration. Scoped administrators can manage ordinary user records in their assigned staff scope. The workspace administrator manages account creation, deletion, role membership, and staff access. **Event Viewer** opens recorded actions by date, module, transaction type, or search.

Open **User Detail** from User Management or the sidebar profile link to update your account, change your password, or sign out. The demo opens with the workspace administrator. Its initial sign-in is `admin` with `PeopleHR-Demo-2026`. An administrator can set a demo password for an employee from **Edit user → Password**. Employee usernames start as their lowercase staff ID. Accounts and salted password hashes are stored in this browser, and the session uses session storage.

Use **System Admin → System → Application Setting** to filter and sort the key-value listing, add a demo key, or update its value. Entries and their dates are saved in this browser. **Encrypt** previews masking and discards the entered value when saving.

Under **System Admin → Site Management**, use **Application** to register a name and route, **Menu** to place it in the sidebar, and **Menu Grouping** to create a submenu or assign applications in bulk. Existing routes open their screens. A registered workspace route without a screen opens the shared demo page. Menu and route changes are saved in this browser, and links to existing programs follow the assigned role’s access.

In **Payroll → Payroll Processing → Payroll Process**, select departments, **Payroll Month**, and **Pay Type**, then choose **Confirm** and **Process**. **Company Rule** sets the payroll dates, **Job Information** assigns a pay type to each employee, and **Payroll Formula** controls the supported earnings and deductions. Processing saves a snapshot. Rerunning the same month and pay type replaces matching unpublished rows. **Update Payroll History** loads snapshots by organization, staff number, and payroll month. Published rows are read-only there.

Fixed allowances and deductions use the amount effective on the payroll end date. Normal entries apply to their selected staff member and payroll month. **Allowance Upload By Type** and **Deduction Upload By Type** validate and preview an Excel workbook before saving its staff entries. Attendance-based allowances count distinct recorded Present or Late days in the payroll dates. **New Year Bonus Process** saves one Basic Pay amount for eligible staff in the service month. The demo uses active employment at month-end for eligibility. **Tax Adjustment** replaces the estimate for an exact staff member and payroll date range when the formula includes Tax.

**Payroll Report** opens the filtered detail, summary, history, tax, bank, and payslip reports. **Payroll Report Comparison By Financial Year** compares published payroll by department, year, and currency. **Tax Report By Financial Year** has staff and month totals with text and graph views. **Payslip For Whole Year** groups published periods by employee. Previews support branded Excel, PDF, and Word exports. **Payroll groups** opens saved groups and supports custom-date drafts. To delete a payroll group, retype its exact name in the confirmation dialog.

In **Payroll → Code Setup → SSB Rate**, add a currency schedule with Basic Pay bands and fixed amounts or percentages. The demo uses the entered MMK band with inclusive, nonoverlapping limits. Enable **SSB Status** in the employee’s **Tax Information (Myanmar)** and include **SSB** in the payroll formula for that pay type. A matching band deducts the employee share from net pay and records the employer share separately. The tax estimate projects the employee share over 12 months as relief. The legacy rate data was unavailable, so the workspace starts with an empty rate listing.

Select **Publish payslips** on a generated group to release its saved payroll rows. Employees can open **My payslips** in the dashboard, including its mobile layout, and see their own published rows in the browser profile that holds the demo workspace. Tabs in that browser profile share published updates. The separate Expo app and other devices require a shared authenticated service for this data.

In **Settings → Payroll → Payroll deduction rates**, configure optional MMK rates per recorded late minute and per approved unpaid workday. Unpaid workdays follow the employee’s scheduled shifts and exclude configured public holidays. Example rates are available in settings and apply after saving. The demo’s Myanmar resident salary tax estimate uses basic relief, projects steady recurring pay, and counts overtime, bonus, and one-time allowances once. Legacy actual-pay proration, insurance, loans, and exchange-rate calculations require the original database rules. Leave uses inclusive calendar days, including weekends, and morning or afternoon leave is 0.5 day on a single date. Overlapping pending or approved requests are blocked, and rejection requires a reason.

Many workbook remarks request further confirmation. Production authentication and permissions require backend services. Personal/family change approvals, live fingerprint devices, Excel imports, email delivery, finalized shift/leave/overtime policies, payroll/tax calculations, and bank transfers require confirmed rules and backend services. Current submenu records and exports provide UI demonstrations for those areas.

## Source layout

- `src/navigation.ts`: grouped sidebar destinations and routes.
- `src/App.tsx`: workspace shell, hash navigation, search, inbox.
- `src/store.tsx` and `src/data.ts`: shared browser state and fictional records.
- `src/pages/`: overview, organization, employee programs, attendance, leave, overtime, payroll, and reports.
- `src/components/ui/`: shadcn/ui sidebar and supporting components.
- `src/components/ui.tsx`: shared buttons, badges, avatars, and dialogs.
- `src/components/pagination.tsx`: shared pagination hook and controls.
- `src/index.css`, `tailwind.config.js`, `public/fonts/`: theme and local font assets.
- `tests/`: Playwright workflows.

Theme tokens match the mobile project: primary `#176B57`, background `#F7F9F8`, dark text `#172E29`, lime `#D9F49C`.
