namespace ic.request;

using { cuid, managed } from '@sap/cds/common';

/**
 * Intercompany Provision Request - Header
 */
entity ICRequest : cuid, managed {
  requestNumber       : String(20);
  requestDate         : Date;
  requesterEmail      : String(100);
  requesterName       : String(100);
  companyCode         : String(4);
  partnerCompanyCode  : String(4);
  fiscalYear          : String(4);
  postingPeriod       : String(2);
  currency            : String(3);
  description         : String(500);
  status              : String(30) default 'Draft';
  l1ApproverEmail     : String(100);
  l2ApproverEmail     : String(100);
  rejectionReason     : String(500);
  sbpaInstanceId      : String(100);
  s4DocumentNumber    : String(10);
  s4FiscalYear        : String(4);
  postingError        : String(1000);
  provisions          : Composition of many ProvisionBatch on provisions.request = $self;
  adiHeader           : Composition of one ADIHeader on adiHeader.request = $self;
}

/**
 * Provision Batch - Line Items attached to an ICRequest
 */
entity ProvisionBatch : cuid {
  request             : Association to ICRequest;
  batchNumber         : Integer;
  batchDescription    : String(200);
  glAccount           : String(10);
  costCenter          : String(10);
  profitCenter        : String(10);
  wbsElement          : String(24);
  amount              : Decimal(13, 2);
  taxCode             : String(2);
  assignment          : String(18);
  itemText            : String(50);
}

/**
 * ADI Document Header - constructed from approved provisions
 */
entity ADIHeader : cuid {
  request             : Association to one ICRequest;
  documentDate        : Date;
  postingDate         : Date;
  documentType        : String(2);
  referenceNumber     : String(16);
  headerText          : String(25);
  companyCode         : String(4);
  currency            : String(3);
  lineItems           : Composition of many ADILineItem on lineItems.adiHeader = $self;
}

/**
 * ADI Line Items - debit/credit entries for the journal
 */
entity ADILineItem : cuid {
  adiHeader           : Association to ADIHeader;
  lineNumber          : Integer;
  debitCreditIndicator : String(1);
  glAccount           : String(10);
  costCenter          : String(10);
  profitCenter        : String(10);
  wbsElement          : String(24);
  amount              : Decimal(13, 2);
  taxCode             : String(2);
  assignment          : String(18);
  itemText            : String(50);
}
