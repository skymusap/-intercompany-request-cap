'use strict';

/**
 * S/4HANA On-Premise posting client.
 *
 * Uses the SOAP API: Journal Entry - Post (Synchronous)
 * API ID: OP_JOURNALENTRYCREATEREQUESTCONF_IN
 *
 * Reads config from environment variables:
 *   S4_BASE_URL   - Base URL of S/4HANA On-Premise system
 *   S4_USERNAME   - Basic auth username
 *   S4_PASSWORD   - Basic auth password
 *
 * Falls back to mock if S4_BASE_URL is not set (local dev).
 */

function buildSoapPayload(adiHeader, lineItems) {
  const lines = lineItems.map(item => `
    <item>
      <GLAccount>${item.glAccount || ''}</GLAccount>
      <DebitCreditCode>${item.debitCreditIndicator}</DebitCreditCode>
      <AmountInTransactionCurrency>${Math.abs(item.amount || 0)}</AmountInTransactionCurrency>
      ${item.costCenter ? `<CostCenter>${item.costCenter}</CostCenter>` : ''}
      ${item.profitCenter ? `<ProfitCenter>${item.profitCenter}</ProfitCenter>` : ''}
      ${item.wbsElement ? `<WBSElement>${item.wbsElement}</WBSElement>` : ''}
      ${item.taxCode ? `<TaxCode>${item.taxCode}</TaxCode>` : ''}
      ${item.assignment ? `<AssignmentReference>${item.assignment}</AssignmentReference>` : ''}
      ${item.itemText ? `<DocumentItemText>${item.itemText}</DocumentItemText>` : ''}
    </item>`).join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                  xmlns:urn="urn:sap-com:document:sap:rfc:functions">
  <soapenv:Header/>
  <soapenv:Body>
    <urn:JOURNALENTRYCREATEREQUESTCONFI_In>
      <CompanyCode>${adiHeader.companyCode}</CompanyCode>
      <DocumentDate>${adiHeader.documentDate}</DocumentDate>
      <PostingDate>${adiHeader.postingDate}</PostingDate>
      <DocumentType>${adiHeader.documentType}</DocumentType>
      <ReferenceDocument>${adiHeader.referenceNumber || ''}</ReferenceDocument>
      <DocumentHeaderText>${adiHeader.headerText || ''}</DocumentHeaderText>
      <CurrencyCode>${adiHeader.currency}</CurrencyCode>
      <items>${lines}
      </items>
    </urn:JOURNALENTRYCREATEREQUESTCONFI_In>
  </soapenv:Body>
</soapenv:Envelope>`;
}

function parseSoapResponse(xmlText) {
  // Extract AccountingDocument and FiscalYear from SOAP response
  const docMatch = xmlText.match(/<AccountingDocument[^>]*>([^<]+)<\/AccountingDocument>/);
  const yearMatch = xmlText.match(/<FiscalYear[^>]*>([^<]+)<\/FiscalYear>/);
  const faultMatch = xmlText.match(/<faultstring[^>]*>([^<]+)<\/faultstring>/);

  if (faultMatch) {
    throw new Error(`S/4HANA SOAP fault: ${faultMatch[1]}`);
  }

  return {
    documentNumber: docMatch ? docMatch[1].trim() : null,
    fiscalYear: yearMatch ? yearMatch[1].trim() : null
  };
}

async function postJournalEntry(adiHeader, lineItems) {
  const { S4_BASE_URL, S4_USERNAME, S4_PASSWORD } = process.env;

  if (!S4_BASE_URL) {
    console.warn('[S4] S4_BASE_URL not set — using mock posting response');
    return { documentNumber: 'MOCK-001', fiscalYear: new Date().getFullYear().toString() };
  }

  const soapBody = buildSoapPayload(adiHeader, lineItems);
  const endpoint = `${S4_BASE_URL}/sap/bc/srt/rfc/sap/journalentrycreaterequestconfi/`;

  const credentials = Buffer.from(`${S4_USERNAME}:${S4_PASSWORD}`).toString('base64');

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/xml; charset=utf-8',
      'SOAPAction': 'urn:sap-com:document:sap:rfc:functions:JOURNALENTRYCREATEREQUESTCONFI_In',
      'Authorization': `Basic ${credentials}`
    },
    body: soapBody
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`S/4HANA SOAP call failed [${response.status}]: ${responseText.substring(0, 500)}`);
  }

  return parseSoapResponse(responseText);
}

module.exports = { postJournalEntry };
