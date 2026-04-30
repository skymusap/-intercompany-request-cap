'use strict';

/**
 * SBPA (SAP Build Process Automation) client.
 *
 * Reads config from environment variables:
 *   SBPA_BASE_URL       - Base URL of the SBPA tenant
 *   SBPA_WORKFLOW_DEF_ID - Workflow definition ID to trigger
 *   SBPA_TOKEN_URL      - OAuth token endpoint
 *   SBPA_CLIENT_ID      - OAuth client ID
 *   SBPA_CLIENT_SECRET  - OAuth client secret
 *
 * If SBPA_BASE_URL is not set, falls back to a mock (local dev mode).
 */

let _tokenCache = null;
let _tokenExpiry = 0;

async function getAccessToken() {
  const { SBPA_TOKEN_URL, SBPA_CLIENT_ID, SBPA_CLIENT_SECRET } = process.env;

  if (!SBPA_TOKEN_URL) {
    return 'mock-token';
  }

  // Return cached token if still valid (with 60s buffer)
  if (_tokenCache && Date.now() < _tokenExpiry - 60000) {
    return _tokenCache;
  }

  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: SBPA_CLIENT_ID,
    client_secret: SBPA_CLIENT_SECRET
  });

  const response = await fetch(SBPA_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });

  if (!response.ok) {
    throw new Error(`Failed to get SBPA token: ${response.status} ${await response.text()}`);
  }

  const data = await response.json();
  _tokenCache = data.access_token;
  _tokenExpiry = Date.now() + (data.expires_in || 3600) * 1000;

  return _tokenCache;
}

async function triggerWorkflow(requestId, requestData) {
  const { SBPA_BASE_URL, SBPA_WORKFLOW_DEF_ID } = process.env;

  if (!SBPA_BASE_URL) {
    console.warn('[SBPA] SBPA_BASE_URL not set — using mock workflow instance');
    return `mock-instance-${Date.now()}`;
  }

  const token = await getAccessToken();

  const totalAmount = (requestData.provisions || []).reduce((sum, b) => sum + (b.amount || 0), 0);

  const payload = {
    definitionId: SBPA_WORKFLOW_DEF_ID,
    context: {
      requestId,
      requestNumber: requestData.requestNumber,
      requesterEmail: requestData.requesterEmail,
      requesterName: requestData.requesterName,
      description: requestData.description,
      l1ApproverEmail: requestData.l1ApproverEmail,
      l2ApproverEmail: requestData.l2ApproverEmail,
      totalAmount,
      companyCode: requestData.companyCode,
      partnerCompanyCode: requestData.partnerCompanyCode
    }
  };

  const response = await fetch(`${SBPA_BASE_URL}/v1/workflow-instances`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`SBPA workflow trigger failed [${response.status}]: ${errText}`);
  }

  const result = await response.json();
  return result.id || result.instanceId;
}

async function getWorkflowStatus(instanceId) {
  const { SBPA_BASE_URL } = process.env;

  if (!SBPA_BASE_URL) {
    return { status: 'RUNNING', id: instanceId };
  }

  const token = await getAccessToken();

  const response = await fetch(`${SBPA_BASE_URL}/v1/workflow-instances/${instanceId}`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  if (!response.ok) {
    throw new Error(`Failed to get workflow status: ${response.status}`);
  }

  return response.json();
}

module.exports = { triggerWorkflow, getWorkflowStatus };
