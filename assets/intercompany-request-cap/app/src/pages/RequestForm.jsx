import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Button,
  Form,
  FormGroup,
  FormItem,
  Input,
  TextArea,
  Label,
  Table,
  TableColumn,
  TableRow,
  TableCell,
  ObjectStatus,
  Title,
  FlexBox,
  MessageStrip,
  Dialog,
  Bar
} from '@ui5/webcomponents-react';

const emptyBatch = (num) => ({
  _key: Date.now() + num,
  batchNumber: num,
  batchDescription: '',
  glAccount: '',
  costCenter: '',
  profitCenter: '',
  wbsElement: '',
  amount: '',
  taxCode: '',
  assignment: '',
  itemText: ''
});

const emptyForm = {
  description: '',
  companyCode: '',
  partnerCompanyCode: '',
  fiscalYear: '',
  postingPeriod: '',
  currency: '',
  requesterName: '',
  requesterEmail: '',
  l1ApproverEmail: '',
  l2ApproverEmail: ''
};

export default function RequestForm({ mode }) {
  const navigate = useNavigate();
  const { id } = useParams();
  const [form, setForm] = useState(emptyForm);
  const [batches, setBatches] = useState([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(mode === 'edit');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [validationMsg, setValidationMsg] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (mode === 'edit' && id) {
      fetch(`/odata/v4/intercompany/ICRequests(${id})?$expand=provisions`)
        .then(r => r.json())
        .then(data => {
          setForm({
            description: data.description || '',
            companyCode: data.companyCode || '',
            partnerCompanyCode: data.partnerCompanyCode || '',
            fiscalYear: data.fiscalYear || '',
            postingPeriod: data.postingPeriod || '',
            currency: data.currency || '',
            requesterName: data.requesterName || '',
            requesterEmail: data.requesterEmail || '',
            l1ApproverEmail: data.l1ApproverEmail || '',
            l2ApproverEmail: data.l2ApproverEmail || ''
          });
          setStatus(data.status || '');
          setBatches((data.provisions || []).map(b => ({ ...b, _key: b.ID })));
          setLoading(false);
        })
        .catch(err => { setError(err.message); setLoading(false); });
    }
  }, [mode, id]);

  const handleChange = (field, value) => setForm(f => ({ ...f, [field]: value }));

  const handleBatchChange = (key, field, value) =>
    setBatches(bs => bs.map(b => b._key === key ? { ...b, [field]: value } : b));

  const addBatch = () =>
    setBatches(bs => [...bs, emptyBatch(bs.length + 1)]);

  const removeBatch = (key) =>
    setBatches(bs => bs.filter(b => b._key !== key).map((b, i) => ({ ...b, batchNumber: i + 1 })));

  const totalAmount = batches.reduce((sum, b) => sum + (parseFloat(b.amount) || 0), 0).toFixed(2);

  const buildPayload = () => ({ ...form, provisions: batches.map(({ _key, ...b }) => b) });

  const saveDraft = async () => {
    setSaving(true);
    setError(null);
    try {
      const url = mode === 'edit'
        ? `/odata/v4/intercompany/ICRequests(${id})`
        : '/odata/v4/intercompany/ICRequests';
      const method = mode === 'edit' ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload())
      });
      if (!res.ok) throw new Error(await res.text());
      navigate('/');
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (batches.length === 0) {
      setValidationMsg('Please add at least one provision batch before submitting.');
      return;
    }
    setConfirmOpen(true);
  };

  const confirmSubmit = async () => {
    setConfirmOpen(false);
    setSaving(true);
    setError(null);
    try {
      // Save first if new
      let requestId = id;
      if (mode === 'create') {
        const res = await fetch('/odata/v4/intercompany/ICRequests', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildPayload())
        });
        if (!res.ok) throw new Error(await res.text());
        const saved = await res.json();
        requestId = saved.ID;
      } else {
        const res = await fetch(`/odata/v4/intercompany/ICRequests(${id})`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildPayload())
        });
        if (!res.ok) throw new Error(await res.text());
      }
      // Submit action
      const actionRes = await fetch(
        `/odata/v4/intercompany/ICRequests(${requestId})/intercompany.submitRequest`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }
      );
      if (!actionRes.ok) throw new Error(await actionRes.text());
      navigate(`/detail/${requestId}`);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p>Loading...</p>;

  return (
    <div>
      <FlexBox justifyContent="SpaceBetween" alignItems="Center" style={{ marginBottom: '1rem' }}>
        <Title level="H2">{mode === 'create' ? 'New Intercompany Request' : 'Edit Request'}</Title>
        {status && <ObjectStatus state={status === 'Rejected' ? 'Negative' : 'None'}>{status}</ObjectStatus>}
      </FlexBox>

      {error && <MessageStrip design="Negative" style={{ marginBottom: '1rem' }}>{error}</MessageStrip>}
      {validationMsg && <MessageStrip design="Warning" style={{ marginBottom: '1rem' }} onClose={() => setValidationMsg(null)}>{validationMsg}</MessageStrip>}

      <Form labelSpan="S4 M4 L4 XL4" style={{ marginBottom: '1.5rem' }}>
        <FormGroup titleText="Request Details">
          <FormItem label={<Label required>Description</Label>}>
            <TextArea value={form.description} rows={3} onInput={e => handleChange('description', e.target.value)} />
          </FormItem>
          <FormItem label={<Label required>Company Code</Label>}>
            <Input value={form.companyCode} maxlength={4} onInput={e => handleChange('companyCode', e.target.value)} />
          </FormItem>
          <FormItem label={<Label required>Partner Company Code</Label>}>
            <Input value={form.partnerCompanyCode} maxlength={4} onInput={e => handleChange('partnerCompanyCode', e.target.value)} />
          </FormItem>
          <FormItem label={<Label required>Fiscal Year</Label>}>
            <Input value={form.fiscalYear} maxlength={4} onInput={e => handleChange('fiscalYear', e.target.value)} />
          </FormItem>
          <FormItem label={<Label required>Posting Period</Label>}>
            <Input value={form.postingPeriod} maxlength={2} onInput={e => handleChange('postingPeriod', e.target.value)} />
          </FormItem>
          <FormItem label={<Label required>Currency</Label>}>
            <Input value={form.currency} maxlength={3} onInput={e => handleChange('currency', e.target.value)} />
          </FormItem>
        </FormGroup>
        <FormGroup titleText="Requester & Approvers">
          <FormItem label={<Label required>Requester Name</Label>}>
            <Input value={form.requesterName} onInput={e => handleChange('requesterName', e.target.value)} />
          </FormItem>
          <FormItem label={<Label required>Requester Email</Label>}>
            <Input type="Email" value={form.requesterEmail} onInput={e => handleChange('requesterEmail', e.target.value)} />
          </FormItem>
          <FormItem label={<Label required>L1 Approver Email</Label>}>
            <Input type="Email" value={form.l1ApproverEmail} onInput={e => handleChange('l1ApproverEmail', e.target.value)} />
          </FormItem>
          <FormItem label={<Label required>L2 Approver Email</Label>}>
            <Input type="Email" value={form.l2ApproverEmail} onInput={e => handleChange('l2ApproverEmail', e.target.value)} />
          </FormItem>
        </FormGroup>
      </Form>

      {/* Provision Batches */}
      <FlexBox justifyContent="SpaceBetween" alignItems="Center" style={{ marginBottom: '0.5rem' }}>
        <Title level="H3">Provision Batches</Title>
        <Button design="Default" onClick={addBatch}>Add Batch</Button>
      </FlexBox>

      <Table
        columns={
          <>
            <TableColumn style={{ width: '50px' }}><span>#</span></TableColumn>
            <TableColumn><span>Description</span></TableColumn>
            <TableColumn><span>G/L Account</span></TableColumn>
            <TableColumn><span>Cost Center</span></TableColumn>
            <TableColumn><span>Profit Center</span></TableColumn>
            <TableColumn><span>WBS Element</span></TableColumn>
            <TableColumn><span>Amount</span></TableColumn>
            <TableColumn><span>Tax Code</span></TableColumn>
            <TableColumn><span>Assignment</span></TableColumn>
            <TableColumn><span>Item Text</span></TableColumn>
            <TableColumn><span>Action</span></TableColumn>
          </>
        }
      >
        {batches.map(b => (
          <TableRow key={b._key}>
            <TableCell><span>{b.batchNumber}</span></TableCell>
            <TableCell><Input value={b.batchDescription} onInput={e => handleBatchChange(b._key, 'batchDescription', e.target.value)} /></TableCell>
            <TableCell><Input value={b.glAccount} maxlength={10} onInput={e => handleBatchChange(b._key, 'glAccount', e.target.value)} /></TableCell>
            <TableCell><Input value={b.costCenter} maxlength={10} onInput={e => handleBatchChange(b._key, 'costCenter', e.target.value)} /></TableCell>
            <TableCell><Input value={b.profitCenter} maxlength={10} onInput={e => handleBatchChange(b._key, 'profitCenter', e.target.value)} /></TableCell>
            <TableCell><Input value={b.wbsElement} maxlength={24} onInput={e => handleBatchChange(b._key, 'wbsElement', e.target.value)} /></TableCell>
            <TableCell><Input type="Number" value={b.amount} onInput={e => handleBatchChange(b._key, 'amount', e.target.value)} /></TableCell>
            <TableCell><Input value={b.taxCode} maxlength={2} onInput={e => handleBatchChange(b._key, 'taxCode', e.target.value)} /></TableCell>
            <TableCell><Input value={b.assignment} maxlength={18} onInput={e => handleBatchChange(b._key, 'assignment', e.target.value)} /></TableCell>
            <TableCell><Input value={b.itemText} maxlength={50} onInput={e => handleBatchChange(b._key, 'itemText', e.target.value)} /></TableCell>
            <TableCell>
              <Button design="Negative" icon="delete" onClick={() => removeBatch(b._key)} />
            </TableCell>
          </TableRow>
        ))}
        {batches.length === 0 && (
          <TableRow>
            <TableCell colSpan={11}><span style={{ color: '#999' }}>No batches added. Click "Add Batch" to start.</span></TableCell>
          </TableRow>
        )}
      </Table>

      <div style={{ textAlign: 'right', marginTop: '0.5rem', fontWeight: 'bold' }}>
        Total Amount: {totalAmount}
      </div>

      <FlexBox justifyContent="End" style={{ gap: '0.5rem', marginTop: '1.5rem' }}>
        <Button design="Transparent" onClick={() => navigate('/')}>Cancel</Button>
        <Button design="Default" onClick={saveDraft} disabled={saving}>Save as Draft</Button>
        <Button
          design="Emphasized"
          onClick={handleSubmit}
          disabled={saving || batches.length === 0}
        >
          Submit
        </Button>
      </FlexBox>

      <Dialog
        open={confirmOpen}
        headerText="Confirm Submission"
        footer={
          <Bar
            endContent={
              <>
                <Button design="Emphasized" onClick={confirmSubmit}>Submit</Button>
                <Button design="Transparent" onClick={() => setConfirmOpen(false)}>Cancel</Button>
              </>
            }
          />
        }
      >
        <p>Are you sure you want to submit this request? It will be sent for approval.</p>
      </Dialog>
    </div>
  );
}
