import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Button,
  Table,
  TableColumn,
  TableRow,
  TableCell,
  ObjectStatus,
  Title,
  FlexBox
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

export default function RequestList() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch('/odata/v4/intercompany/ICRequests?$expand=provisions')
      .then(r => r.json())
      .then(data => {
        setRequests(data.value || []);
        setLoading(false);
      })
      .catch(err => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  const totalAmount = (request) => {
    const batches = request.provisions || [];
    return batches.reduce((sum, b) => sum + (parseFloat(b.amount) || 0), 0).toFixed(2);
  };

  if (loading) return <p>Loading...</p>;
  if (error) return <p style={{ color: 'red' }}>Error: {error}</p>;

  return (
    <div>
      <FlexBox justifyContent="SpaceBetween" alignItems="Center" style={{ marginBottom: '1rem' }}>
        <Title level="H2">Intercompany Requests</Title>
        <Button design="Emphasized" onClick={() => navigate('/new')}>New Request</Button>
      </FlexBox>
      <Table
        columns={
          <>
            <TableColumn><span>Request Number</span></TableColumn>
            <TableColumn><span>Description</span></TableColumn>
            <TableColumn><span>Company Code</span></TableColumn>
            <TableColumn><span>Partner Company</span></TableColumn>
            <TableColumn><span>Currency</span></TableColumn>
            <TableColumn><span>Total Amount</span></TableColumn>
            <TableColumn><span>Status</span></TableColumn>
            <TableColumn><span>Created At</span></TableColumn>
            <TableColumn><span>Actions</span></TableColumn>
          </>
        }
      >
        {requests.map(req => (
          <TableRow
            key={req.ID}
            style={{ cursor: 'pointer' }}
            onClick={() => navigate(`/detail/${req.ID}`)}
          >
            <TableCell><span>{req.requestNumber}</span></TableCell>
            <TableCell><span>{req.description}</span></TableCell>
            <TableCell><span>{req.companyCode}</span></TableCell>
            <TableCell><span>{req.partnerCompanyCode}</span></TableCell>
            <TableCell><span>{req.currency}</span></TableCell>
            <TableCell><span>{totalAmount(req)}</span></TableCell>
            <TableCell>
              <ObjectStatus state={STATUS_STATE[req.status] || 'None'}>
                {req.status}
              </ObjectStatus>
            </TableCell>
            <TableCell>
              <span>{req.createdAt ? new Date(req.createdAt).toLocaleDateString() : ''}</span>
            </TableCell>
            <TableCell onClick={e => e.stopPropagation()}>
              {(req.status === 'Draft' || req.status === 'Rejected') && (
                <Button design="Transparent" onClick={() => navigate(`/edit/${req.ID}`)}>Edit</Button>
              )}
              <Button design="Transparent" onClick={() => navigate(`/detail/${req.ID}`)}>View</Button>
            </TableCell>
          </TableRow>
        ))}
      </Table>
    </div>
  );
}
