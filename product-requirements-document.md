# Product Requirements Document (PRD)

**Title:** Intercompany Request Form with Provisions Management and ADI Posting  
**Date:** 2026-04-29  
**Owner:** Finance / Accounting Team  
**Solution Category:** BTP Extension, SAP Build Process Automation

---

## Product Purpose & Value Proposition

**Elevator Pitch:**  
Finance teams currently lack a structured digital interface to capture intercompany provision requests with multiple batch entries, route them through a governed approval process, and automatically post approved accounting entries to S/4HANA. This solution eliminates manual effort, reduces errors, and enforces a consistent 2-level approval gate before any financial posting.

**Business Need:**  
Intercompany provisions are currently captured manually without a standardised digital workflow. There is no structured form to record provision batches, no automated conversion to ADI (Accounting Document Interface) format, and no consistent approval chain before entries hit S/4HANA. This creates audit gaps, posting errors, and delays in financial close.

**Expected Value:**  
- Reduction in manual data entry effort and associated errors for intercompany provisions  
- Enforced governance through 2-level approval before any S/4HANA posting  
- Full audit trail from provision request creation to accounting document confirmation  
- Faster financial close cycle due to automated document construction and posting

**Product Objectives (Prioritized):**
1. Provide a structured, multi-batch provision request form with a clean digital experience
2. Automate the 2-level approval workflow (Department Head → Finance Controller) via SBPA
3. Convert approved provisions into valid ADI documents and post them to S/4HANA On-Premise synchronously
4. Enable requesters to revise and resubmit rejected requests without losing context

---

## User Profiles & Personas

### Primary Persona: The Requester (Finance Team Member)

A finance team member responsible for initiating intercompany provision requests. They deal with multiple provision batches in each period, manually preparing ADI entries today. They are comfortable with SAP-style business forms but frustrated by the lack of a digital, traceable workflow. They need a clear form to capture batch-level details, submit for approval, and track the status of their request without chasing approvers by email.

### Secondary Persona: Department Head (Level 1 Approver)

A line manager or department head who reviews provision requests originating from their team. They need to understand what is being provisioned, for which batch, and for what amount before approving. They work across multiple systems and need approval tasks surfaced clearly — ideally in their inbox via SBPA — without navigating a complex finance application.

### Secondary Persona: Finance Controller (Level 2 Approver)

The final approval authority before any accounting entry is posted to S/4HANA. They validate the financial completeness and correctness of the ADI document structure — header data, G/L accounts, cost centres, and amounts. They need confidence that Level 1 has already validated the business justification so they can focus on financial accuracy.

### Other User Types

- **Finance Administrator**: Monitors posting status, handles exceptions (e.g., failed postings), and manages the lifecycle of requests in the system.

---

## Goals and Non-Goals

### Goals (In Scope)

- Provide a web form for creating intercompany provision requests with header fields and multiple provision batch line items
- Store requests in the CAP backend with full lifecycle state management (Draft → Submitted → L1 Pending → L2 Pending → Approved → Posted / Rejected)
- Trigger an SBPA workflow instance on submission, routing to Level 1 (Department Head) then Level 2 (Finance Controller) approvers
- Support rejection with comments; allow requester to revise and resubmit
- Construct ADI documents (header + line items) from approved provision data in the CAP service layer
- Post the ADI document to S/4HANA On-Premise using the Journal Entry - Post (Synchronous) SOAP API
- Store S/4HANA posting confirmation (document number, fiscal year) against the request record
- Provide the requester and finance administrator with a request list view showing status per request

### Non-Goals (Out of Scope)

- Automatic determination of G/L accounts or cost centres (these are entered manually on the form per the spec sheet)
- Integration with S/4HANA Public or Private Cloud editions (On-Premise only in scope)
- Reversal or cancellation of already-posted accounting documents via this application
- Document attachment management (e.g., upload supporting files)
- Mobile-native application (responsive web is sufficient)
- Direct SBPA workflow design tool — the SBPA workflow definition is created separately in SAP Build Process Automation studio

---

## Requirements

### Must-Have Requirements

**R01**: Intercompany Provision Request Form

- **Problem to Solve**: Users have no structured digital form to capture provision header details and multiple batch line items in one transaction.
- **User Story**: As a Requester, I need a web form to enter provision request header data and add multiple batch line items so that all required information is captured before submission.
- **Acceptance Criteria**:
  - Given I am on the new request form, when I fill in the header and add at least one provision batch line item and click Submit, then a request record is created in the system with status "Submitted."
  - Given the form is open, when I add, edit, or remove batch line items, then the line items table updates dynamically without page reload.
  - Form fields are derived from the specification sheet (Details Specs.xlsx, Sheet 3 — Provision et ADIs). Final field list to be applied once provided.
- **Maps to Objective**: Objective 1
- **Priority Rank**: 1

**R02**: Request Lifecycle and Status Management

- **Problem to Solve**: There is no central place to track the status of a provision request from creation to posting.
- **User Story**: As a Requester or Finance Administrator, I need to see the current status of every request so that I know where it is in the process at any time.
- **Acceptance Criteria**:
  - Given a list view, each request shows its ID, requester, submission date, and current status.
  - Status transitions follow: Draft → Submitted → L1 Pending → L2 Pending → Approved → Posted (or Rejected at L1/L2, then Revised → resubmitted).
- **Maps to Objective**: Objectives 1 and 4
- **Priority Rank**: 2

**R03**: SBPA Workflow Integration — 2-Level Approval

- **Problem to Solve**: No governed approval process currently exists before provisions are posted to S/4HANA, creating compliance risk.
- **User Story**: As a Finance Controller, I need to approve provision requests after the Department Head has reviewed them so that only validated entries reach S/4HANA.
- **Acceptance Criteria**:
  - Given a request is submitted, when the CAP backend calls the SBPA REST API, then a workflow instance is created and the request status moves to "L1 Pending."
  - Given a Level 1 approver approves, then the request status moves to "L2 Pending" and the Finance Controller receives an approval task.
  - Given a Level 2 approver approves, then the request status moves to "Approved" and the ADI posting process is triggered.
  - Given an approver at either level rejects, then the request status moves to "Rejected," the requester is notified, and the request can be revised and resubmitted.
- **Maps to Objective**: Objective 2
- **Priority Rank**: 3

**R04**: ADI Document Construction

- **Problem to Solve**: Provision batch data must be transformed into a valid ADI document (header + line items) before S/4HANA posting, which is currently done manually.
- **User Story**: As the system, I need to automatically construct an ADI header and line items from the approved provision batches so that a valid journal entry can be posted to S/4HANA.
- **Acceptance Criteria**:
  - Given a request is fully approved, when ADI construction is triggered, then an ADI header record and one line item per provision batch are created in the CAP data model.
  - ADI field mapping follows the specification sheet (Details Specs.xlsx, Sheet 3). Field mapping to be applied once provided.
- **Maps to Objective**: Objective 3
- **Priority Rank**: 4

**R05**: S/4HANA On-Premise Accounting Document Posting

- **Problem to Solve**: After approval, the accounting entry must be posted to S/4HANA, which currently requires manual FI user action.
- **User Story**: As a Finance Administrator, I need the approved ADI document to be automatically posted to S/4HANA so that the accounting entry is created without manual intervention.
- **Acceptance Criteria**:
  - Given an ADI document is constructed, when the CAP backend calls the Journal Entry - Post (Synchronous) SOAP API (`OP_JOURNALENTRYCREATEREQUESTCONF_IN`), then the S/4HANA document number and fiscal year are returned and stored.
  - Given the API returns a posting error, then the request status moves to "Posting Failed" and the finance administrator is notified.
  - Given posting succeeds, then request status moves to "Posted."
- **Maps to Objective**: Objective 3
- **Priority Rank**: 5

**R06**: Revision and Resubmission

- **Problem to Solve**: When a request is rejected, the requester has no digital path to revise and resubmit it.
- **User Story**: As a Requester, I need to revise a rejected request and resubmit it so that I don't need to start from scratch after a rejection.
- **Acceptance Criteria**:
  - Given a request has status "Rejected," when the requester opens it, they can edit header and line items and resubmit.
  - On resubmission, a new SBPA workflow instance is triggered and the request status resets to "L1 Pending."
  - Rejection comments from the previous review cycle are visible to the requester during revision.
- **Maps to Objective**: Objective 4
- **Priority Rank**: 6

---

## Solution Architecture

**Architecture Overview:**  
A BTP Extension consisting of a CAP Node.js backend (deployed on SAP BTP Cloud Foundry) and a React frontend using SAP UI5 Web Components. The CAP backend manages request state, constructs ADI documents, integrates with SBPA for workflow, and calls S/4HANA On-Premise for posting via BTP Destination Service and SAP Cloud Connector.

**Key Components:**

- **React Frontend (UI5 Web Components)**: Provision request form, batch line item table (add/remove rows), request list view with status, detail view with approval history
- **CAP Node.js Backend**: Entity definitions for requests, provision batches, ADI headers, ADI line items; service handlers for submission, ADI construction, and posting; SBPA and S/4HANA client integrations
- **SAP Build Process Automation (SBPA)**: Workflow process with 2 sequential human task steps (L1: Department Head, L2: Finance Controller); rejection path with comment capture; callback to CAP on approval/rejection decisions
- **SAP S/4HANA On-Premise**: Journal entry posting system; accessed via SOAP API `OP_JOURNALENTRYCREATEREQUESTCONF_IN`
- **BTP Destination Service + SAP Cloud Connector**: Secure connectivity from BTP to S/4HANA On-Premise
- **SAP HANA Cloud**: Persistence layer for CAP entities

**Integration Points:**

- **SBPA REST API**: Called from CAP backend on request submission to create workflow instances; SBPA callbacks received on approval/rejection decisions
- **S/4HANA On-Premise** (`OP_JOURNALENTRYCREATEREQUESTCONF_IN`): Synchronous SOAP call from CAP after final approval; returns accounting document number
- **S/4HANA Intercompany Allowlist** (`OP_API_FCO_ICO_RESTRICTION_0001`): Optional read-only OData call to validate company code pairs

**Deployment Environments:**

- **Development**: BTP subaccount, mock S/4HANA destination, SBPA sandbox tenant
- **Production**: BTP subaccount, Cloud Connector to production S/4HANA, SBPA production tenant

### Automation & Agent Behaviour

**Automation Level:** Rule-based workflow automation

**Actions the system performs without human approval:**
- Constructing the ADI document header and line items from approved provision data
- Calling the S/4HANA posting API after Level 2 approval
- Updating request status on workflow callbacks from SBPA

**Actions that require human review or approval:**
- Level 1 approval by Department Head (via SBPA task)
- Level 2 approval by Finance Controller (via SBPA task)

**Model or engine used:** SAP Build Process Automation (workflow engine); no AI/ML model involved

**Guardrails & fail-safes:**
- S/4HANA posting is only triggered after both approval levels are confirmed
- Failed postings are surfaced as "Posting Failed" status; no silent failures
- Resubmission requires requester to explicitly re-edit and submit; no automatic re-triggering

---

## Milestones

### M1: Request Submitted

- **Description**: A requester has completed and submitted an intercompany provision request with at least one provision batch.
- **Achieved when**: Request record exists in CAP with status "Submitted" and at least one provision batch line item.
- **Log on achievement**: `M1.achieved: Intercompany provision request submitted [requestId]`
- **Log on miss**: `M1.missed: Provision request submission failed or abandoned [requestId]`

### M2: Level 1 Approved

- **Description**: The Department Head has reviewed and approved the request in SBPA.
- **Achieved when**: SBPA workflow L1 task is completed with "Approved" decision and request status moves to "L2 Pending."
- **Log on achievement**: `M2.achieved: Level 1 approval granted by Department Head [requestId]`
- **Log on miss**: `M2.missed: Level 1 approval rejected or timed out [requestId]`

### M3: Level 2 Approved

- **Description**: The Finance Controller has reviewed and given final approval.
- **Achieved when**: SBPA workflow L2 task is completed with "Approved" decision and request status moves to "Approved."
- **Log on achievement**: `M3.achieved: Level 2 approval granted by Finance Controller [requestId]`
- **Log on miss**: `M3.missed: Level 2 approval rejected or timed out [requestId]`

### M4: ADI Document Constructed

- **Description**: The CAP service has successfully transformed provision batch data into ADI header and line items.
- **Achieved when**: ADI header and all line item records are created in CAP with valid field values ready for posting.
- **Log on achievement**: `M4.achieved: ADI document constructed [requestId, adiDocId]`
- **Log on miss**: `M4.missed: ADI document construction failed [requestId, errorDetails]`

### M5: S/4HANA Posting Confirmed

- **Description**: The accounting document has been successfully posted to S/4HANA On-Premise and the document number is stored.
- **Achieved when**: S/4HANA API returns a posting confirmation with document number and fiscal year; request status moves to "Posted."
- **Log on achievement**: `M5.achieved: Accounting document posted to S/4HANA [requestId, s4DocumentNumber, fiscalYear]`
- **Log on miss**: `M5.missed: S/4HANA posting failed [requestId, errorCode, errorMessage]`

---

## Risks, Assumptions, and Dependencies

### Risks

- **SBPA tenant connectivity**: The CAP backend requires proper SBPA service binding and OAuth configuration. If SBPA is not yet provisioned, workflow integration will be blocked.
- **Cloud Connector availability**: Secure On-Premise S/4HANA connectivity requires SAP Cloud Connector installation and configuration. Delays in connector setup will block posting testing.
- **Field mapping completeness**: ADI document construction depends on the field list from the specification sheet (Details Specs.xlsx, Sheet 3). Implementation of form fields and posting payload is blocked until this is confirmed.

### Assumptions

- The SBPA workflow process definition (2-level approval with rejection callback) will be created in SBPA studio separately; the CAP backend will trigger it via REST and receive callbacks.
- S/4HANA On-Premise system is accessible from BTP via an established Cloud Connector and Destination.
- Form field definitions will be provided from the specification sheet before frontend and ADI construction implementation begins.
- Company code and controlling area master data required for G/L posting are already maintained in S/4HANA.

### Dependencies

- **Details Specs.xlsx (Sheet 3 - Provision et ADIs)**: Form fields, ADI header fields, and line item fields
- **SBPA tenant**: Provisioned and workflow process deployed
- **SAP Cloud Connector**: Installed and tunnel to S/4HANA On-Premise configured
- **BTP Destination**: HTTP destination pointing to S/4HANA with correct authentication

---

## Appendix

### Glossary

- **ADI**: Accounting Document Interface — the structured header + line item representation of a journal entry passed to S/4HANA for posting
- **SBPA**: SAP Build Process Automation — SAP's low-code workflow automation product used for the 2-level approval workflow
- **Provision (Provision lot/batch)**: A financial provision entry capturing amounts to be recognised intercompany across one or more batches
- **L1 / L2**: Level 1 (Department Head) and Level 2 (Finance Controller) approvers in the workflow

### References

- S/4HANA On-Premise Journal Entry - Post (Synchronous): `OP_JOURNALENTRYCREATEREQUESTCONF_IN`
- S/4HANA Accounting Document - Read: `API_OPLACCTGDOCITEMCUBE_SRV`
- S/4HANA Intercompany Allowlist: `OP_API_FCO_ICO_RESTRICTION_0001`
- Specification: Details Specs.xlsx, Sheet 3 — Provision et ADIs (field definitions)
