'use strict';

const cds = require('@sap/cds');

/**
 * Constructs an ADI (Accounting Document Interface) document from
 * an approved ICRequest and its provision batches.
 *
 * For each provision batch two line items are generated:
 *   - Debit line  (S): the originating company code entry
 *   - Credit line (H): the clearing/offsetting entry for partner company
 */
async function constructADIDocument(request, provisionBatches) {
  const today = new Date().toISOString().split('T')[0];

  const adiHeaderId = cds.utils.uuid();
  const lineItems = [];
  let lineNumber = 1;

  for (const batch of provisionBatches) {
    // Debit line - S
    lineItems.push({
      ID: cds.utils.uuid(),
      adiHeader_ID: adiHeaderId,
      lineNumber: lineNumber++,
      debitCreditIndicator: 'S',
      glAccount: batch.glAccount,
      costCenter: batch.costCenter,
      profitCenter: batch.profitCenter,
      wbsElement: batch.wbsElement,
      amount: batch.amount,
      taxCode: batch.taxCode,
      assignment: batch.assignment,
      itemText: batch.itemText
    });

    // Credit line - H (offsetting / clearing entry)
    lineItems.push({
      ID: cds.utils.uuid(),
      adiHeader_ID: adiHeaderId,
      lineNumber: lineNumber++,
      debitCreditIndicator: 'H',
      glAccount: batch.glAccount, // clearing account; can be overridden per config
      costCenter: null,
      profitCenter: null,
      wbsElement: null,
      amount: batch.amount,
      taxCode: batch.taxCode,
      assignment: batch.assignment,
      itemText: `IC Clearing - ${batch.itemText || batch.batchDescription || ''}`.substring(0, 50)
    });
  }

  const adiHeader = {
    ID: adiHeaderId,
    request_ID: request.ID,
    documentDate: today,
    postingDate: today,
    documentType: 'SA',
    referenceNumber: (request.requestNumber || '').substring(0, 16),
    headerText: (request.description || '').substring(0, 25),
    companyCode: request.companyCode,
    currency: request.currency,
    lineItems
  };

  return adiHeader;
}

module.exports = { constructADIDocument };
