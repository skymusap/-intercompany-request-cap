import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Button,
  Form,
  FormGroup,
  FormItem,
  Label,
  Text,
  Table,
  TableColumn,
  TableRow,
  TableCell,
  ObjectStatus,
  Title,
  FlexBox,
  MessageStrip,
  Dialog,
  Bar,
  TextArea,
  Panel
} from '@ui5/webcomponents-react';

const STATUS_STATE = {
  Draft: 'None',
  Submitted: 'Information',
  L1Pending: 'Critical',
  L2Pending: 'Critical',
  Approved: 'Positive',
  Rejected: 'Negative',
  PostingFailed: 'Negative',
  Posted: 'Positive'
};

export default function RequestDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [req, setReq] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectingLevel, setRejectingLevel] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const loadRequest = () => {
    fetch(`/odata/v4/intercompany/ICRequests(${id})?$expand=provisions,adiHeader($expand=lineItems)`)
      .then(r => r.json())
      .then(data => { setReq(data); setLoading(false); })
      .catch(err => { setError(err.message); setLoading(false); });
  };

  useEffect(() => { loadRequest(); }, [id]);

  const callAction = async (action, payload = {}) => {
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await fetch(
        `/odata/v4/intercompany/ICRequests(${id})/intercompany.${action}`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
      );
      if (!res.ok) throw new Error(await res.text());
      loadRequest();
    } catch (e) {
      setActionError(e.message);
    } finally {
      setActionLoading(false);
    }
  };

  const openRejectDialog = (level) => {
    setRejectingLevel(level);
    setRejectionReason('');
    setRejectDialogOpen(true);
  };

  const confirmReject = async () => {
    setRejectDialogOpen(false);
    const action = rejectingLevel === 1 ? 'rejectL1' : 'rejectL2';
    await callAction(action, { rejectionReason });
  };

  if (loading) return <p>Loading...</p>;
  if (error) return <p style={{ color: 'red' }}>Error: {error}</p>;
  if (!req) return <p>Not found.</p>;

  const provisions = req.provisions || [];
  const adiHeader = req.adiHeader;
  const lineItems = adiHeader?.lineItems || [];
  const totalAmount = provisions.reduce((s, b) => s + (parseFloat(b.amount) || 0), 0).toFixed(2);

  return (
    <div>
      <FlexBox justifyContent="SpaceBetween" alignItems="Center" style={{ marginBottom: '1rem' }}>
        <Title level="H2">Request: {req.requestNumber}</Title>
        <FlexBox style={{ gap: '0.5rem' }} alignItems="Center">
          <ObjectStatus state={STATUS_STATE[req.status] || 'None'}>{req.status}</ObjectStatus>
          <Button design="Transparent" onClick={() => navigate('/')}>← Back</Button>
        </FlexBox>
      </FlexBox>

      {actionError && <MessageStrip design="Negative" style={{ marginBottom: '1rem' }}>{actionError}</MessageStrip>}

      {/* Rejection reason */}
      {req.status === 'Rejected' && req.rejectionReason && (
        <MessageStrip design="Negative" style={{ marginBottom: '1rem' }}>
          <strong>Rejection Reason:</strong> {req.rejectionReason}
        </MessageStrip>
      )}

      {/* Posted info */}
      {req.status === 'Posted' && (
        <MessageStrip design="Positive" style={{ marginBottom: '1rem' }}>
          Posted to S/4HANA — Document: <strong>{req.s4DocumentNumber}</strong>, Fiscal Year: <strong>{req.s4FiscalYear}</strong>
        </MessageStrip>
      )}
      {req.status === 'PostingFailed' && (
        <MessageStrip design="Negative" style={{ marginBottom: '1rem' }}>
          <strong>Posting Failed:</strong> {req.postingError}
        </MessageStrip>
      )}

      <Form labelSpan="S4 M4 L4 XL4" style={{ marginBottom: '1.5rem' }}>
        <FormGroup titleText="Request Details">
          <FormItem label={<Label>Request Number</Label>}><Text>{req.requestNumber}</Text></FormItem>
          <FormItem label={<Label>Description</Label>}><Text>{req.description}</Text></FormItem>
          <FormItem label={<Label>Company Code</Label>}><Text>{req.companyCode}</Text></FormItem>
          <FormItem label={<Label>Partner Company Code</Label>}><Text>{req.partnerCompanyCode}</Text></FormItem>
          <FormItem label={<Label>Fiscal Year</Label>}><Text>{req.fiscalYear}</Text></FormItem>
          <FormItem label={<Label>Posting Period</Label>}><Text>{req.postingPeriod}</Text></FormItem>
          <FormItem label={<Label>Currency</Label>}><Text>{req.currency}</Text></FormItem>
          <FormItem label={<Label>Request Date</Label>}><Text>{req.requestDate}</Text></FormItem>
        </FormGroup>
        <FormGroup titleText="Requester & Approvers">
          <FormItem label={<Label>Requester Name</Label>}><Text>{req.requesterName}</Text></FormItem>
          <FormItem label={<Label>Requester Email</Label>}><Text>{req.requesterEmail}</Text></FormItem>
          <FormItem label={<Label>L1 Approver Email</Label>}><Text>{req.l1ApproverEmail}</Text></FormItem>
          <FormItem label={<Label>L2 Approver Email</Label>}><Text>{req.l2ApproverEmail}</Text></FormItem>
        </FormGroup>
      </Form>

      {/* Provision Batches */}
      <Title level="H3" style={{ marginBottom: '0.5rem' }}>Provision Batches</Title>
      <Table
        columns={
          <>
            <TableColumn><span>#</span></TableColumn>
            <TableColumn><span>Description</span></TableColumn>
            <TableColumn><span>G/L Account</span></TableColumn>
            <TableColumn><span>Cost Center</span></TableColumn>
            <TableColumn><span>Profit Center</span></TableColumn>
            <TableColumn><span>WBS Element</span></TableColumn>
            <TableColumn><span>Amount</span></TableColumn>
            <TableColumn><span>Tax Code</span></TableColumn>
          </>
        }
        style={{ marginBottom: '1rem' }}
      >
        {provisions.map(b => (
          <TableRow key={b.ID}>
            <TableCell><span>{b.batchNumber}</span></TableCell>
            <TableCell><span>{b.batchDescription}</span></TableCell>
            <TableCell><span>{b.glAccount}</span></TableCell>
            <TableCell><span>{b.costCenter}</span></TableCell>
            <TableCell><span>{b.profitCenter}</span></TableCell>
            <TableCell><span>{b.wbsElement}</span></TableCell>
            <TableCell><span>{b.amount}</span></TableCell>
            <TableCell><span>{b.taxCode}</span></TableCell>
          </TableRow>
        ))}
      </Table>
      <div style={{ textAlign: 'right', fontWeight: 'bold', marginBottom: '1.5rem' }}>
        Total: {totalAmount} {req.currency}
      </div>

      {/* ADI Document Section */}
      {['Approved', 'Posted', 'PostingFailed'].includes(req.status) && adiHeader && (
        <Panel headerText="ADI Document" style={{ marginBottom: '1.5rem' }}>
          <Form labelSpan="S4 M4 L4 XL4">
            <FormItem label={<Label>Document Date</Label>}><Text>{adiHeader.documentDate}</Text></FormItem>
            <FormItem label={<Label>Posting Date</Label>}><Text>{adiHeader.postingDate}</Text></FormItem>
            <FormItem label={<Label>Document Type</Label>}><Text>{adiHeader.documentType}</Text></FormItem>
            <FormItem label={<Label>Reference Number</Label>}><Text>{adiHeader.referenceNumber}</Text></FormItem>
            <FormItem label={<Label>Header Text</Label>}><Text>{adiHeader.headerText}</Text></FormItem>
          </Form>
          <Title level="H4" style={{ margin: '0.5rem 0' }}>ADI Line Items</Title>
          <Table
            columns={
              <>
                <TableColumn><span>#</span></TableColumn>
                <TableColumn><span>D/C</span></TableColumn>
                <TableColumn><span>G/L Account</span></TableColumn>
                <TableColumn><span>Cost Center</span></TableColumn>
                <TableColumn><span>Amount</span></TableColumn>
                <TableColumn><span>Tax Code</span></TableColumn>
                <TableColumn><span>Item Text</span></TableColumn>
              </>
            }
          >
            {lineItems.map(li => (
              <TableRow key={li.ID}>
                <TableCell><span>{li.lineNumber}</span></TableCell>
                <TableCell><span>{li.debitCreditIndicator === 'S' ? 'Debit' : 'Credit'}</span></TableCell>
                <TableCell><span>{li.glAccount}</span></TableCell>
                <TableCell><span>{li.costCenter}</span></TableCell>
                <TableCell><span>{li.amount}</span></TableCell>
                <TableCell><span>{li.taxCode}</span></TableCell>
                <TableCell><span>{li.itemText}</span></TableCell>
              </TableRow>
            ))}
          </Table>
        </Panel>
      )}

      {/* Approval Actions */}
      <FlexBox style={{ gap: '0.5rem', marginTop: '1rem' }}>
        {req.status === 'L1Pending' && (
          <>
            <Button design="Emphasized" onClick={() => callAction('approveL1', { comment: '' })} disabled={actionLoading}>
              Approve (L1)
            </Button>
            <Button design="Negative" onClick={() => openRejectDialog(1)} disabled={actionLoading}>
              Reject (L1)
            </Button>
          </>
        )}
        {req.status === 'L2Pending' && (
          <>
            <Button design="Emphasized" onClick={() => callAction('approveL2', { comment: '' })} disabled={actionLoading}>
              Approve & Post (L2)
            </Button>
            <Button design="Negative" onClick={() => openRejectDialog(2)} disabled={actionLoading}>
              Reject (L2)
            </Button>
          </>
        )}
        {req.status === 'Rejected' && (
          <Button design="Emphasized" onClick={() => navigate(`/edit/${id}`)}>Edit & Resubmit</Button>
        )}
        {req.status === 'PostingFailed' && (
          <Button design="Emphasized" onClick={() => callAction('approveL2', { comment: 'Retry' })} disabled={actionLoading}>
            Retry Posting
          </Button>
        )}
      </FlexBox>

      {/* Reject Dialog */}
      <Dialog
        open={rejectDialogOpen}
        headerText={`Reject Request (L${rejectingLevel})`}
        footer={
          <Bar
            endContent={
              <>
                <Button design="Negative" onClick={confirmReject} disabled={!rejectionReason.trim()}>
                  Confirm Reject
                </Button>
                <Button design="Transparent" onClick={() => setRejectDialogOpen(false)}>Cancel</Button>
              </>
            }
          />
        }
      >
        <div style={{ padding: '0.5rem', minWidth: '300px' }}>
          <Label required>Rejection Reason</Label>
          <TextArea
            value={rejectionReason}
            rows={4}
            style={{ width: '100%', marginTop: '0.5rem' }}
            onInput={e => setRejectionReason(e.target.value)}
            placeholder="Enter rejection reason..."
          />
        </div>
      </Dialog>
    </div>
  );
}
