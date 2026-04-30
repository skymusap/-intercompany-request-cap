# Specification: intercompany-request-cap

> **Guidelines**: Read [guidelines.md](../guidelines.md) and [guidelines-cap.md](../guidelines-cap.md) before executing ANY tasks below. Follow all constraints described there throughout execution.

## Basic Setup

- [ ] Read the project input (`product-requirements-document.md`, `intent.md`)
- [ ] Invoke the `cap-development` skill from `assets/intercompany-request-cap/` to set up the CAP project structure
- [ ] Install dependencies (`npm install`), validate the project starts (`cds watch`) and responds

---

## Data Model (`db/schema.cds`)

- [ ] Define entity `ICRequest` with fields:
  - `ID` : UUID (key)
  - `requestNumber` : String(20) — auto-generated sequence
  - `requestDate` : Date
  - `requesterEmail` : String(100)
  - `requesterName` : String(100)
  - `companyCode` : String(4) — requesting company code
  - `partnerCompanyCode` : String(4) — intercompany partner
  - `fiscalYear` : String(4)
  - `postingPeriod` : String(2)
  - `currency` : String(3)
  - `description` : String(500)
  - `status` : String(30) — enum: Draft | Submitted | L1Pending | L2Pending | Approved | Rejected | PostingFailed | Posted
  - `l1ApproverEmail` : String(100)
  - `l2ApproverEmail` : String(100)
  - `rejectionReason` : String(500)
  - `sbpaInstanceId` : String(100) — SBPA workflow instance ID
  - `s4DocumentNumber` : String(10) — posted accounting document number
  - `s4FiscalYear` : String(4)
  - `postingError` : String(1000)
  - `createdAt`, `modifiedAt` (managed fields via `cuid` and `managed` aspects)
  - Composition to `ProvisionBatches`
  - Composition to `ADIHeader`

- [ ] Define entity `ProvisionBatch` with fields:
  - `ID` : UUID (key)
  - `request_ID` : UUID (association to `ICRequest`)
  - `batchNumber` : Integer — sequence within request
  - `batchDescription` : String(200)
  - `glAccount` : String(10)
  - `costCenter` : String(10)
  - `profitCenter` : String(10)
  - `wbsElement` : String(24)
  - `amount` : Decimal(13,2)
  - `taxCode` : String(2)
  - `assignment` : String(18)
  - `itemText` : String(50)

- [ ] Define entity `ADIHeader` with fields:
  - `ID` : UUID (key)
  - `request_ID` : UUID (1-to-1 association to `ICRequest`)
  - `documentDate` : Date
  - `postingDate` : Date
  - `documentType` : String(2) — e.g. `SA`
  - `referenceNumber` : String(16)
  - `headerText` : String(25)
  - `companyCode` : String(4)
  - `currency` : String(3)
  - Composition to `ADILineItems`

- [ ] Define entity `ADILineItem` with fields:
  - `ID` : UUID (key)
  - `adiHeader_ID` : UUID (association to `ADIHeader`)
  - `lineNumber` : Integer
  - `debitCreditIndicator` : String(1) — `S` (debit) or `H` (credit)
  - `glAccount` : String(10)
  - `costCenter` : String(10)
  - `profitCenter` : String(10)
  - `wbsElement` : String(24)
  - `amount` : Decimal(13,2)
  - `taxCode` : String(2)
  - `assignment` : String(18)
  - `itemText` : String(50)

- [ ] Add CDS `using` imports and `namespace` declaration
- [ ] Run `cds compile db/` to verify schema compiles without errors

---

## Service Definition (`srv/intercompany-service.cds`)

- [ ] Expose `ICRequests` entity with full CRUD for requesters (Draft and Rejected status only allow edit)
- [ ] Expose `ProvisionBatches` entity projected from `ICRequest.provisions`
- [ ] Expose `ADIHeaders` and `ADILineItems` as read-only projections (system-managed)
- [ ] Define action `submitRequest(requestId: UUID)` on `ICRequests` entity — transitions Draft/Rejected → Submitted, triggers SBPA workflow
- [ ] Define action `approveL1(requestId: UUID, comment: String)` — L1 approver action → transitions L1Pending → L2Pending
- [ ] Define action `rejectL1(requestId: UUID, rejectionReason: String)` — → transitions L1Pending → Rejected
- [ ] Define action `approveL2(requestId: UUID, comment: String)` — L2 approver action → triggers ADI construction + S/4HANA posting → transitions L2Pending → Approved → Posted
- [ ] Define action `rejectL2(requestId: UUID, rejectionReason: String)` — → transitions L2Pending → Rejected
- [ ] Add `@readonly` annotation to computed/system fields
- [ ] Annotate service with `@requires: 'authenticated-user'`

---

## Service Handlers (`srv/intercompany-service.js`)

### Lifecycle Validations

- [ ] `BEFORE CREATE ICRequests`: auto-generate `requestNumber` using sequence (e.g. `ICR-YYYY-NNNN`), set `status = 'Draft'`
- [ ] `BEFORE UPDATE ICRequests`: reject updates if `status` is not `Draft` or `Rejected` (return 409 with clear message)
- [ ] `BEFORE DELETE ICRequests`: only allow delete if status is `Draft`

### `submitRequest` Action Handler

- [ ] Validate request has at least one `ProvisionBatch` line item; return 400 if empty
- [ ] Set `status = 'Submitted'`
- [ ] Call SBPA workflow trigger (see SBPA Integration section below)
- [ ] On SBPA success: set `sbpaInstanceId`, set `status = 'L1Pending'`, save
- [ ] On SBPA failure: keep `status = 'Submitted'`, return error

### `approveL1` Action Handler

- [ ] Validate current status is `L1Pending`; return 409 if not
- [ ] Set `status = 'L2Pending'`
- [ ] (Optional) Notify L2 approver by updating workflow context in SBPA or logging the approval decision
- [ ] Save changes

### `rejectL1` Action Handler

- [ ] Validate current status is `L1Pending`; return 409 if not
- [ ] Set `status = 'Rejected'`, store `rejectionReason`
- [ ] Save changes

### `approveL2` Action Handler

- [ ] Validate current status is `L2Pending`; return 409 if not
- [ ] Set `status = 'Approved'`
- [ ] Call `constructADIDocument(requestId)` (see ADI Construction below)
- [ ] Call `postToS4HANA(adiHeader)` (see S/4HANA Integration below)
- [ ] On success: set `status = 'Posted'`, store `s4DocumentNumber`, `s4FiscalYear`
- [ ] On failure: set `status = 'PostingFailed'`, store `postingError`
- [ ] Save changes

### `rejectL2` Action Handler

- [ ] Validate current status is `L2Pending`; return 409 if not
- [ ] Set `status = 'Rejected'`, store `rejectionReason`
- [ ] Save changes

---

## ADI Document Construction (`srv/lib/adi-builder.js`)

- [ ] Create helper module `srv/lib/adi-builder.js`
- [ ] Function `constructADIDocument(request, provisionBatches)`:
  - Create `ADIHeader` record linked to request:
    - `documentDate` = today
    - `postingDate` = today
    - `documentType` = `'SA'`
    - `referenceNumber` = `request.requestNumber`
    - `headerText` = `request.description` (truncated to 25 chars)
    - `companyCode` = `request.companyCode`
    - `currency` = `request.currency`
  - For each `ProvisionBatch`, create 2 `ADILineItem` records:
    - Debit line (`S`): maps `glAccount`, `costCenter`, `profitCenter`, `wbsElement`, `amount`, `taxCode`, `assignment`, `itemText` from batch
    - Credit line (`H`): maps to `partnerCompanyCode`'s clearing account (configurable); same amount with opposite sign
  - Line numbers assigned sequentially starting at 1
  - Return the constructed `ADIHeader` with nested `ADILineItems`
- [ ] Field mapping to be updated once specification sheet fields (Details Specs.xlsx, Sheet 3) are confirmed

---

## SBPA Workflow Integration (`srv/lib/sbpa-client.js`)

- [ ] Create helper module `srv/lib/sbpa-client.js`
- [ ] Read SBPA configuration from environment variables:
  - `SBPA_BASE_URL` — SBPA REST API base URL
  - `SBPA_WORKFLOW_DEF_ID` — SBPA workflow definition ID
  - `SBPA_CLIENT_ID`, `SBPA_CLIENT_SECRET`, `SBPA_TOKEN_URL` — OAuth credentials
- [ ] Implement `getAccessToken()`: fetch OAuth bearer token from `SBPA_TOKEN_URL` using client credentials grant; cache token until expiry
- [ ] Implement `triggerWorkflow(requestId, requestData)`:
  - POST to `{SBPA_BASE_URL}/v1/workflow-instances`
  - Payload: `{ definitionId: SBPA_WORKFLOW_DEF_ID, context: { requestId, requestNumber, requesterEmail, requesterName, description, l1ApproverEmail, l2ApproverEmail, totalAmount } }`
  - Return `instanceId` on success
- [ ] Implement `getWorkflowStatus(instanceId)`: GET workflow instance status for monitoring
- [ ] Add fallback: if `SBPA_BASE_URL` is not set (local dev), log a warning and return a mock `instanceId` so the rest of the flow continues
- [ ] Handle HTTP errors with meaningful messages (400, 401, 403, 500)

---

## S/4HANA On-Premise Integration (`srv/lib/s4-posting-client.js`)

- [ ] Create helper module `srv/lib/s4-posting-client.js`
- [ ] Read S/4HANA configuration from environment variables:
  - `S4_BASE_URL` — S/4HANA On-Premise system base URL (via BTP Destination or direct)
  - `S4_USERNAME`, `S4_PASSWORD` — Basic auth credentials (or use Destination Service binding)
- [ ] Implement `postJournalEntry(adiHeader, adiLineItems)`:
  - Build SOAP XML payload for `OP_JOURNALENTRYCREATEREQUESTCONF_IN` (Journal Entry - Post Synchronous)
  - SOAP body must include:
    - `CompanyCode`, `DocumentDate`, `PostingDate`, `DocumentType`, `ReferenceDocument`, `DocumentHeaderText`, `CurrencyCode`
    - For each line item: `GLAccount`, `DebitCreditCode`, `AmountInTransactionCurrency`, `CostCenter`, `ProfitCenter`, `WBSElement`, `TaxCode`, `AssignmentReference`, `DocumentItemText`
  - POST to `{S4_BASE_URL}/sap/bc/srt/wsdl/srvc_...` (exact endpoint to be configured per S/4HANA system)
  - Parse SOAP response to extract `AccountingDocument` number and `FiscalYear`
  - Return `{ documentNumber, fiscalYear }`
- [ ] Add fallback: if `S4_BASE_URL` is not set (local dev), return mock `{ documentNumber: 'MOCK-001', fiscalYear: '2024' }`
- [ ] Handle SOAP faults and HTTP errors; extract fault string from SOAP response XML

---

## Seed / Test Data (`db/data/`)

- [ ] Create `db/data/ICRequests.csv` with 3 sample requests in various statuses (Draft, L1Pending, Posted)
- [ ] Create `db/data/ProvisionBatches.csv` with 2–3 batches per sample request

---

## UI Application (`assets/intercompany-request-cap/app/`)

The frontend is a React application using SAP UI5 Web Components. It communicates with the CAP OData v4 service.

### Request List Page (`app/src/pages/RequestList.jsx`)

- [ ] Display a table using `@ui5/webcomponents-react` `Table` component with columns:
  - Request Number, Description, Company Code, Partner Company Code, Currency, Status, Created At, Actions
- [ ] Add status badges using `@ui5/webcomponents-react` `ObjectStatus` with semantic colours:
  - Draft → grey, Submitted → blue, L1Pending / L2Pending → orange, Approved → green, Rejected → red, PostingFailed → red, Posted → green
- [ ] Add "New Request" button → navigates to the create form
- [ ] Row click → navigates to Request Detail page
- [ ] Fetch data from `GET /odata/v4/intercompany/ICRequests?$expand=provisions`
- [ ] Show total amount per request (sum of provision batch amounts) in a summary column

### Request Form Page (`app/src/pages/RequestForm.jsx`)

Used for both Create (new) and Edit (Rejected requests). Layout uses `@ui5/webcomponents-react` `Form` and `FormGroup` components.

**Header Section:**
- [ ] Fields: Description (TextArea), Company Code, Partner Company Code, Fiscal Year, Posting Period, Currency, Requester Name, Requester Email, L1 Approver Email, L2 Approver Email
- [ ] All fields required except WBS/profit centre (optional at header level)
- [ ] Display current Status (read-only badge) when editing

**Provision Batches Section:**
- [ ] Render an editable `Table` with columns: Batch #, Description, G/L Account, Cost Center, Profit Center, WBS Element, Amount, Tax Code, Assignment, Item Text, Actions
- [ ] "Add Batch" button appends a new empty row to the table
- [ ] Each row is editable inline using `Input` components inside table cells
- [ ] "Remove" icon button per row to delete that batch
- [ ] Batch numbers auto-increment as rows are added
- [ ] Show total amount footer row (sum of all batch amounts)

**Form Actions:**
- [ ] "Save as Draft" button — PATCH request to save without submitting
- [ ] "Submit" button — calls `submitRequest` OData action; confirm dialog before submitting
- [ ] "Cancel" button — navigates back to list
- [ ] Disable Submit if no provision batch exists (show inline validation message)

### Request Detail Page (`app/src/pages/RequestDetail.jsx`)

- [ ] Read-only display of all header fields using `@ui5/webcomponents-react` `ObjectPage` or `Form`
- [ ] Provision Batches table (read-only)
- [ ] ADI Document section (visible once status is Approved or later): show ADI Header fields and ADI Line Items table
- [ ] Approval/Action panel based on current status:
  - If `L1Pending` and user is L1 approver: show "Approve" and "Reject" buttons → call `approveL1` / `rejectL1` actions; rejection requires comment input
  - If `L2Pending` and user is L2 approver: show "Approve" and "Reject" buttons → call `approveL2` / `rejectL2` actions; rejection requires comment input
  - If `Rejected`: show "Edit & Resubmit" button → opens form in edit mode
  - If `Posted`: show S/4HANA document number and fiscal year
  - If `PostingFailed`: show error message and "Retry Posting" button (calls `approveL2` again)
- [ ] Show rejection reason prominently when status is Rejected
- [ ] "Back" button → returns to list

### Routing and App Shell (`app/src/App.jsx`)

- [ ] Set up React Router with routes:
  - `/` → Request List
  - `/new` → Request Form (create mode)
  - `/edit/:id` → Request Form (edit mode for Rejected requests)
  - `/detail/:id` → Request Detail
- [ ] Add `@ui5/webcomponents-react` `ShellBar` at top with title "Intercompany Request Management" and SAP logo
- [ ] Navigation between pages via `useNavigate` hook

---

## Tests (`srv/tests/`)

- [ ] Test `submitRequest` action: request with no provision batches → expect 400 error
- [ ] Test `submitRequest` action: valid request (with batches, SBPA mock returns instanceId) → expect status `L1Pending` and `sbpaInstanceId` set
- [ ] Test `rejectL1` action: valid L1Pending request → expect status `Rejected`, `rejectionReason` stored
- [ ] Test `approveL1` action: valid L1Pending request → expect status `L2Pending`
- [ ] Test `approveL2` action: valid L2Pending request (S/4HANA mock returns document number) → expect status `Posted`, `s4DocumentNumber` stored
- [ ] Test `rejectL2` action: valid L2Pending request → expect status `Rejected`
- [ ] Test ADI construction: given 2 provision batches, `constructADIDocument` produces ADI header + 4 line items (2 debit, 2 credit)
- [ ] Test status guard: attempt to update a `Posted` request → expect 409

---

## Final Validation

- [ ] Run `cds compile srv/` — must pass with no errors
- [ ] Run `cds watch` — service must start on port 4004
- [ ] Curl `GET /odata/v4/intercompany/ICRequests` — must return seeded data
- [ ] Curl `POST /odata/v4/intercompany/ICRequests/submitRequest` with valid payload — must transition status
- [ ] Open browser at `http://localhost:4004` — UI must load, list page renders with sample data
- [ ] Verify form page: add/remove provision batch rows works, Submit button disabled when no batches
- [ ] Verify detail page: ADI section visible for Approved/Posted requests, approval actions visible per status
- [ ] Run all tests and confirm they pass
