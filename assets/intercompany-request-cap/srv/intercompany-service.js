'use strict';

const cds = require('@sap/cds');
const { constructADIDocument } = require('./lib/adi-builder');
const { triggerWorkflow } = require('./lib/sbpa-client');
const { postJournalEntry } = require('./lib/s4-posting-client');

module.exports = class IntercompanyService extends cds.ApplicationService {

  async init() {
    const { ICRequests, ProvisionBatches, ADIHeaders, ADILineItems } = this.entities;

    // ─── Auto-generate requestNumber and set initial status ───────────────────
    this.before('CREATE', ICRequests, async (req) => {
      const year = new Date().getFullYear();
      const count = await SELECT.one`count(*) as cnt`.from(ICRequests);
      const seq = String((count?.cnt || 0) + 1).padStart(4, '0');
      req.data.requestNumber = `ICR-${year}-${seq}`;
      req.data.status = 'Draft';
    });

    // ─── Guard updates: only Draft or Rejected may be edited ─────────────────
    this.before('UPDATE', ICRequests, async (req) => {
      const id = req.data.ID || (req.params && req.params[0] && req.params[0].ID);
      if (!id) return;
      const existing = await SELECT.one.from(ICRequests).where({ ID: id });
      if (!existing) return req.reject(404, 'Request not found');
      if (!['Draft', 'Rejected'].includes(existing.status)) {
        return req.reject(409, `Cannot edit request with status '${existing.status}'. Only Draft or Rejected requests can be modified.`);
      }
    });

    // ─── Guard delete: only Draft ─────────────────────────────────────────────
    this.before('DELETE', ICRequests, async (req) => {
      const id = req.data.ID || (req.params && req.params[0] && req.params[0].ID);
      if (!id) return;
      const existing = await SELECT.one.from(ICRequests).where({ ID: id });
      if (existing && existing.status !== 'Draft') {
        return req.reject(409, `Cannot delete request with status '${existing.status}'. Only Draft requests can be deleted.`);
      }
    });

    // ─── ACTION: submitRequest ────────────────────────────────────────────────
    this.on('submitRequest', ICRequests, async (req) => {
      const { ID } = req.params[0];

      const request = await SELECT.one.from(ICRequests).where({ ID });
      if (!request) return req.reject(404, 'Request not found');
      if (!['Draft', 'Rejected'].includes(request.status)) {
        return req.reject(409, `Request is in status '${request.status}' and cannot be submitted.`);
      }

      // Validate at least one provision batch
      const batches = await SELECT.from(ProvisionBatches).where({ request_ID: ID });
      if (!batches || batches.length === 0) {
        return req.reject(400, 'At least one provision batch line item is required before submitting.');
      }

      // Trigger SBPA workflow
      let instanceId;
      try {
        const provisionData = batches.map(b => ({ amount: b.amount }));
        instanceId = await triggerWorkflow(ID, { ...request, provisions: provisionData });
      } catch (err) {
        return req.reject(502, `Failed to trigger approval workflow: ${err.message}`);
      }

      // Update status to L1Pending
      await UPDATE(ICRequests).set({ status: 'L1Pending', sbpaInstanceId: instanceId }).where({ ID });
      return SELECT.one.from(ICRequests).where({ ID });
    });

    // ─── ACTION: approveL1 ────────────────────────────────────────────────────
    this.on('approveL1', ICRequests, async (req) => {
      const { ID } = req.params[0];
      const n = await UPDATE(ICRequests).set({ status: 'L2Pending' }).where({ ID, status: 'L1Pending' });
      if (!n) return req.reject(409, 'Request is not in L1Pending status or does not exist.');
      return SELECT.one.from(ICRequests).where({ ID });
    });

    // ─── ACTION: rejectL1 ────────────────────────────────────────────────────
    this.on('rejectL1', ICRequests, async (req) => {
      const { ID } = req.params[0];
      const { rejectionReason } = req.data;
      const n = await UPDATE(ICRequests).set({ status: 'Rejected', rejectionReason }).where({ ID, status: 'L1Pending' });
      if (!n) return req.reject(409, 'Request is not in L1Pending status or does not exist.');
      return SELECT.one.from(ICRequests).where({ ID });
    });

    // ─── ACTION: approveL2 ────────────────────────────────────────────────────
    this.on('approveL2', ICRequests, async (req) => {
      const { ID } = req.params[0];

      const request = await SELECT.one.from(ICRequests).where({ ID, status: 'L2Pending' });
      if (!request) return req.reject(409, 'Request is not in L2Pending status or does not exist.');

      await UPDATE(ICRequests).set({ status: 'Approved' }).where({ ID });

      // Construct ADI document
      const batches = await SELECT.from(ProvisionBatches).where({ request_ID: ID });
      let adiHeader;
      try {
        adiHeader = await constructADIDocument(request, batches);
        await INSERT.into(ADIHeaders).entries({
          ID: adiHeader.ID,
          request_ID: adiHeader.request_ID,
          documentDate: adiHeader.documentDate,
          postingDate: adiHeader.postingDate,
          documentType: adiHeader.documentType,
          referenceNumber: adiHeader.referenceNumber,
          headerText: adiHeader.headerText,
          companyCode: adiHeader.companyCode,
          currency: adiHeader.currency
        });
        if (adiHeader.lineItems.length > 0) {
          await INSERT.into(ADILineItems).entries(adiHeader.lineItems);
        }
      } catch (err) {
        await UPDATE(ICRequests).set({ status: 'PostingFailed', postingError: `ADI construction failed: ${err.message}` }).where({ ID });
        return req.reject(500, `ADI document construction failed: ${err.message}`);
      }

      // Post to S/4HANA
      try {
        const { documentNumber, fiscalYear } = await postJournalEntry(adiHeader, adiHeader.lineItems);
        await UPDATE(ICRequests).set({
          status: 'Posted',
          s4DocumentNumber: documentNumber,
          s4FiscalYear: fiscalYear,
          postingError: null
        }).where({ ID });
      } catch (err) {
        await UPDATE(ICRequests).set({ status: 'PostingFailed', postingError: err.message }).where({ ID });
        return req.reject(502, `S/4HANA posting failed: ${err.message}`);
      }

      return SELECT.one.from(ICRequests).where({ ID });
    });

    // ─── ACTION: rejectL2 ────────────────────────────────────────────────────
    this.on('rejectL2', ICRequests, async (req) => {
      const { ID } = req.params[0];
      const { rejectionReason } = req.data;
      const n = await UPDATE(ICRequests).set({ status: 'Rejected', rejectionReason }).where({ ID, status: 'L2Pending' });
      if (!n) return req.reject(409, 'Request is not in L2Pending status or does not exist.');
      return SELECT.one.from(ICRequests).where({ ID });
    });

    return super.init();
  }
};
