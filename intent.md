# Intercompany Request Form with Provisions and ADI Posting

Intercompany Provision Request Management with ADI document generation, SBPA 2-level approval workflow, and S/4HANA On-Premise accounting document posting.

## Business challenge

Finance and accounting teams need a structured digital form to capture intercompany provision requests with multiple batch line items. These provisions must be converted into ADI (Accounting Document Interface) documents — with proper headers and line items — and routed through a 2-level approval workflow (Department Head → Finance Controller) via SAP Build Process Automation (SBPA). Once fully approved, the system automatically posts the accounting document to S/4HANA On-Premise via API. Rejected requests can be revised and resubmitted by the requester.

## Key Milestones

1. **Request Submitted** — Requester fills and submits an intercompany provision request with one or more provision batches.
2. **Level 1 Approval** — Department Head reviews and approves or rejects the request in SBPA.
3. **Level 2 Approval** — Finance Controller reviews and gives final approval or rejection.
4. **ADI Document Generated** — System converts approved provisions into ADI header + line items structure ready for posting.
5. **S/4HANA Posting Confirmed** — ADI document posted to S/4HANA On-Premise via Journal Entry API and confirmation status recorded.
6. **Resubmission** — Rejected requests can be revised and resubmitted by the requester, restarting the workflow.

## Business Architecture (RBA)

### End-to-End Process

Record to Report (RecordToReportBPV2486)

### Process Hierarchy

```
Record to Report (E2E)
└── Record to Report (Phase)
    └── Perform accounting and financial close
        └── Perform financial accounting (BA-2678_001)
```

### Summary

The intercompany provision request process maps to the "Record to Report" E2E under "Perform accounting and financial close," covering financial accounting (journal entry creation, intercompany posting) with a custom approval gate implemented via SBPA before S/4HANA posting.

## Fit Gap Analysis

| Requirement (business) | Standard asset(s) found | API ORD ID | MCP Server ORD ID | Gap? | Notes / assumptions |
| ---------------------- | ----------------------- | ---------- | ----------------- | ---- | ------------------- |
| Intercompany provision request form (multi-batch) | None (custom UI required) | — | — | Yes | Custom BTP React form needed; fields to be confirmed from spec sheet |
| ADI header + line item document construction | SAP S/4HANA (General Ledger Accounting) | — | — | Partial | ADI structure must be custom-built in CAP layer before posting |
| 2-level approval workflow (Dept Head → Finance Controller) | SAP Build Process Automation (SBPA) | — | — | No | SBPA explicitly requested; workflow instances triggered from CAP backend |
| Resubmission after rejection | SAP Build Process Automation | — | — | No | SBPA workflow supports re-triggering; requester notified via email |
| Accounting document posting to S/4HANA On-Premise (synchronous) | SAP S/4HANA On-Premise | `sap.s4:apiResource:OP_JOURNALENTRYCREATEREQUESTCONF_IN:v1` | — | No | SOAP API: Journal Entry - Post (Synchronous) for On-Premise |
| Accounting document read-back / confirmation | SAP S/4HANA On-Premise | `sap.s4:apiResource:API_OPLACCTGDOCITEMCUBE_SRV:v1` | — | No | OData: Accounting Document - Read for status confirmation |
| Intercompany posting allowlist validation | SAP S/4HANA On-Premise | `sap.s4:apiResource:OP_API_FCO_ICO_RESTRICTION_0001:v1` | — | No | Read-only; used to validate company code pairs before posting |

### Key findings

- No standard SAP product covers the custom provision request form with multi-batch input — a BTP Extension (CAP + React) is required.
- SAP S/4HANA On-Premise provides the necessary SOAP/OData APIs for synchronous journal entry posting and document read-back.
- SBPA is explicitly requested for workflow orchestration; CAP backend will trigger SBPA workflow instances via REST API on submission.
- ADI document (header + line items) must be constructed in the CAP service layer from provision batch data before calling the S/4HANA posting API.
- No MCP servers found for the relevant S/4HANA On-Premise APIs; direct API calls will be used via SAP Integration Suite or BTP Destination Service.
- Fields and form structure will be finalized from the provided specification sheet (Details Specs.xlsx, Sheet 3 - Provision et ADIs).

## Recommendations

### Intercompany Provision Request Management — BTP Extension with SBPA Integration

#### Executive Summary

Build a BTP Extension consisting of a CAP Node.js backend and a React (UI5 Web Components) frontend form, integrated with SAP Build Process Automation for 2-level approval and SAP S/4HANA On-Premise for accounting document posting.

#### Recommended Solution

1. **React Frontend (SAP UI5 Web Components)**: A structured form to capture the intercompany request header and provision line items across multiple batches. Form state managed in the CAP backend.
2. **CAP Node.js Backend**: Manages request lifecycle (draft, submitted, under approval, approved, rejected, posted), constructs the ADI document (header + line items), triggers SBPA workflow on submission, and calls S/4HANA posting API on final approval.
3. **SAP Build Process Automation (SBPA)**: Workflow with 2 sequential approval tasks — Level 1: Department Head, Level 2: Finance Controller. On rejection, notification sent to requester to allow revision and resubmission. Triggered programmatically from the CAP backend.
4. **S/4HANA On-Premise Integration**: Uses `Journal Entry - Post (Synchronous)` SOAP API (`OP_JOURNALENTRYCREATEREQUESTCONF_IN`) for document posting after final approval. Uses `Accounting Document - Read` OData service for confirmation. BTP Destination Service used for secure connectivity.

#### Problem Statement

Finance teams currently lack a structured digital interface for capturing intercompany provision requests with multiple batch entries. The manual process is error-prone, lacks an audit trail, and has no standardized approval gate before accounting entries are created in S/4HANA.

#### Affected User Roles

- **Requester** (Finance team member): Creates and submits intercompany provision requests
- **Department Head** (Level 1 Approver): Reviews and approves/rejects requests in SBPA
- **Finance Controller** (Level 2 Approver): Provides final approval/rejection in SBPA
- **Finance Administrator**: Monitors posting status and handles exceptions

#### Important factors

##### Audit trail and traceability
Every request, approval decision, rejection reason, and posting confirmation is stored in the CAP database, providing a full audit trail for financial compliance.

##### Multi-batch provisions
The form must support adding/removing provision line items dynamically across different batches, with each batch contributing to the ADI document line items.

##### ADI document integrity
The CAP service must correctly map provision batches to ADI header and line item fields before posting. Field mapping will be finalized from the specification sheet.

#### Potential risks

##### SBPA connectivity from BTP
The CAP backend must be configured with proper SBPA service binding and OAuth credentials to trigger workflow instances. This requires SBPA tenant setup and API access configuration.

##### S/4HANA On-Premise connectivity
Requires an SAP Cloud Connector setup and BTP Destination configured for the On-Premise S/4HANA system. The synchronous SOAP posting API requires proper RFC/HTTP configuration.

##### Field mapping completeness
The ADI document field mapping depends on the specification sheet (Details Specs.xlsx, Sheet 3). Implementation should proceed once those fields are confirmed.

#### Recommended solution category

BTP Extension, SAP Build Process Automation

#### Intent fit
82%
