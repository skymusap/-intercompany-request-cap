'use strict';

const cds = require('@sap/cds');
const test = cds.test(__dirname + '/..');

let srv, ICRequests, ProvisionBatches, ADIHeaders, ADILineItems;

beforeAll(async () => {
  srv = await cds.connect.to('IntercompanyService');
  ({ ICRequests, ProvisionBatches, ADIHeaders, ADILineItems } = srv.entities);
});

// ─── Helpers ─────────────────────────────────────────────────────────────────
async function createRequest(overrides = {}) {
  const id = cds.utils.uuid();
  await INSERT.into(ICRequests).entries({
    ID: id,
    requestNumber: `ICR-TEST-${Date.now()}`,
    status: 'Draft',
    requesterEmail: 'test@test.com',
    requesterName: 'Test User',
    companyCode: '1000',
    partnerCompanyCode: '2000',
    fiscalYear: '2024',
    postingPeriod: '04',
    currency: 'EUR',
    description: 'Test Request',
    l1ApproverEmail: 'l1@test.com',
    l2ApproverEmail: 'l2@test.com',
    ...overrides
  });
  return id;
}

async function addBatch(requestId) {
  const batchId = cds.utils.uuid();
  await INSERT.into(ProvisionBatches).entries({
    ID: batchId,
    request_ID: requestId,
    batchNumber: 1,
    batchDescription: 'Test Batch',
    glAccount: '6010100000',
    costCenter: 'CC1000',
    amount: 10000.00,
    taxCode: 'V0'
  });
  return batchId;
}

// Bound action call helper
const send = (event, data, id) =>
  srv.send({ event, entity: 'ICRequests', params: [{ ID: id }], data: data || {} });

// ─── submitRequest ────────────────────────────────────────────────────────────
describe('submitRequest', () => {
  it('should reject when no provision batches exist', async () => {
    const id = await createRequest();
    await expect(send('submitRequest', {}, id)).rejects.toMatchObject({ code: 400 });
  });

  it('should set status to L1Pending when batches exist (mock SBPA)', async () => {
    const id = await createRequest();
    await addBatch(id);
    await send('submitRequest', {}, id);
    const result = await SELECT.one.from(ICRequests).where({ ID: id });
    expect(result.status).toBe('L1Pending');
    expect(result.sbpaInstanceId).toBeTruthy();
  });
});

// ─── rejectL1 ────────────────────────────────────────────────────────────────
describe('rejectL1', () => {
  it('should set status to Rejected and store rejectionReason', async () => {
    const id = await createRequest({ status: 'L1Pending', sbpaInstanceId: 'wf-001' });
    await send('rejectL1', { rejectionReason: 'Budget not approved' }, id);
    const result = await SELECT.one.from(ICRequests).where({ ID: id });
    expect(result.status).toBe('Rejected');
    expect(result.rejectionReason).toBe('Budget not approved');
  });

  it('should reject when status is not L1Pending', async () => {
    const id = await createRequest({ status: 'Draft' });
    await expect(send('rejectL1', { rejectionReason: 'nope' }, id))
      .rejects.toMatchObject({ code: 409 });
  });
});

// ─── approveL1 ───────────────────────────────────────────────────────────────
describe('approveL1', () => {
  it('should transition from L1Pending to L2Pending', async () => {
    const id = await createRequest({ status: 'L1Pending', sbpaInstanceId: 'wf-002' });
    await send('approveL1', { comment: 'Looks good' }, id);
    const result = await SELECT.one.from(ICRequests).where({ ID: id });
    expect(result.status).toBe('L2Pending');
  });
});

// ─── approveL2 ───────────────────────────────────────────────────────────────
describe('approveL2', () => {
  it('should set Posted status, store document number, and create ADI with 2 line items', async () => {
    const id = await createRequest({ status: 'L2Pending', sbpaInstanceId: 'wf-003' });
    await addBatch(id);

    await send('approveL2', { comment: 'Final approval' }, id);
    const result = await SELECT.one.from(ICRequests).where({ ID: id });

    expect(result.status).toBe('Posted');
    expect(result.s4DocumentNumber).toBeTruthy();

    const adi = await SELECT.one.from(ADIHeaders).where({ request_ID: id });
    expect(adi).toBeTruthy();
    expect(adi.companyCode).toBe('1000');

    const lines = await SELECT.from(ADILineItems).where({ adiHeader_ID: adi.ID });
    expect(lines).toHaveLength(2);
    expect(lines.find(l => l.debitCreditIndicator === 'S')).toBeTruthy();
    expect(lines.find(l => l.debitCreditIndicator === 'H')).toBeTruthy();
  });
});

// ─── rejectL2 ────────────────────────────────────────────────────────────────
describe('rejectL2', () => {
  it('should set status to Rejected with reason', async () => {
    const id = await createRequest({ status: 'L2Pending', sbpaInstanceId: 'wf-004' });
    await send('rejectL2', { rejectionReason: 'Incorrect G/L account' }, id);
    const result = await SELECT.one.from(ICRequests).where({ ID: id });
    expect(result.status).toBe('Rejected');
    expect(result.rejectionReason).toBe('Incorrect G/L account');
  });
});

// ─── ADI document construction ───────────────────────────────────────────────
describe('ADI document construction', () => {
  it('should produce 4 line items for 2 provision batches (2 debit + 2 credit)', async () => {
    const { constructADIDocument } = require('../srv/lib/adi-builder');
    const request = {
      ID: cds.utils.uuid(),
      requestNumber: 'ICR-TEST-ADI',
      companyCode: '1000',
      currency: 'EUR',
      description: 'ADI Test'
    };
    const batches = [
      { glAccount: '6010100000', costCenter: 'CC1', amount: 5000, taxCode: 'V0', assignment: 'A1', itemText: 'Batch1' },
      { glAccount: '6010200000', costCenter: 'CC2', amount: 3000, taxCode: 'V0', assignment: 'A2', itemText: 'Batch2' }
    ];
    const adi = await constructADIDocument(request, batches);
    expect(adi.lineItems).toHaveLength(4);
    expect(adi.lineItems.filter(l => l.debitCreditIndicator === 'S')).toHaveLength(2);
    expect(adi.lineItems.filter(l => l.debitCreditIndicator === 'H')).toHaveLength(2);
    expect(adi.documentType).toBe('SA');
    expect(adi.companyCode).toBe('1000');
  });
});

// ─── status guard ─────────────────────────────────────────────────────────────
describe('status guard', () => {
  it('should reject UPDATE on a Posted request', async () => {
    const id = await createRequest({ status: 'Posted' });
    await expect(
      srv.run(UPDATE(ICRequests).set({ description: 'Modified' }).where({ ID: id }))
    ).rejects.toMatchObject({ code: 409 });
  });
});
