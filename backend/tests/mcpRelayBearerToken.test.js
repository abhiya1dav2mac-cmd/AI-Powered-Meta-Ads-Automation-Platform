import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMcpRelay, executeToolDirect } from '../src/Controllers/Metamcp.js';
import { updateWorkspaceConnection } from '../src/Services/connectionStore.js';
import { encryptToken } from '../src/Services/metaOauth.js';

test('1. handleMcpRelay executes upload_sheet_rows_to_meta_ads without ReferenceError for bearerToken', async () => {
  const workspaceId = 'test_ws_mcp_relay';
  const mockToken = 'EAABtest_mock_meta_access_token_12345';
  const encrypted = encryptToken(mockToken);

  // Pre-configure connection with encrypted access token
  await updateWorkspaceConnection(workspaceId, {
    encryptedAccessToken: encrypted,
    handshakeStatus: 'connected',
    selectedAdAccountId: 'act_1416124059911929',
  });

  let responseStatusCode = null;
  let responseData = null;

  const mockReq = {
    params: { workspaceId },
    headers: {
      authorization: `Bearer ${mockToken}`,
    },
    body: {
      jsonrpc: '2.0',
      id: 'req_12345',
      method: 'tools/call',
      params: {
        name: 'upload_sheet_rows_to_meta_ads',
        arguments: {
          worksheetTitle: 'Test Tab',
          startRow: 2,
          endRow: 2,
        },
      },
    },
  };

  const mockRes = {
    status(code) {
      responseStatusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    },
  };

  await handleMcpRelay(mockReq, mockRes);

  assert.equal(responseStatusCode, 200, `Expected HTTP 200 status, got ${responseStatusCode}`);
  assert.ok(responseData, 'Response data must exist');
  assert.equal(responseData.jsonrpc, '2.0');
  assert.equal(responseData.id, 'req_12345');

  // Verify it did not throw ReferenceError: bearerToken is not defined
  if (responseData.error) {
    assert.doesNotMatch(
      responseData.error.message,
      /bearerToken is not defined/,
      'Must not throw ReferenceError: bearerToken is not defined'
    );
  }
});

test('2. handleMcpRelay falls back to decrypting McpConnection token when Authorization header is absent', async () => {
  const workspaceId = 'test_ws_mcp_relay_fallback';
  const mockToken = 'EAABtest_fallback_token_999';
  const encrypted = encryptToken(mockToken);

  await updateWorkspaceConnection(workspaceId, {
    encryptedAccessToken: encrypted,
    handshakeStatus: 'connected',
    selectedAdAccountId: 'act_1416124059911929',
  });

  let responseStatusCode = null;
  let responseData = null;

  const mockReq = {
    params: { workspaceId },
    headers: {}, // No authorization header
    body: {
      jsonrpc: '2.0',
      id: 'req_fallback_1',
      method: 'tools/call',
      params: {
        name: 'upload_sheet_row_ad',
        arguments: {
          worksheetTitle: 'Fallback Tab',
          rowNumber: 2,
        },
      },
    },
  };

  const mockRes = {
    status(code) {
      responseStatusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    },
  };

  await handleMcpRelay(mockReq, mockRes);

  assert.equal(responseStatusCode, 200);
  assert.ok(responseData);
  if (responseData.error) {
    assert.doesNotMatch(
      responseData.error.message,
      /bearerToken is not defined/,
      'Must not throw ReferenceError: bearerToken is not defined when decrypting from MongoDB'
    );
  }
});

test('3. executeToolDirect handles upload_sheet_rows_to_meta_ads cleanly without upstream MCP errors', async () => {
  const workspaceId = 'test_ws_direct_call';
  const mockToken = 'EAABtest_direct_call_token_555';
  const encrypted = encryptToken(mockToken);

  await updateWorkspaceConnection(workspaceId, {
    encryptedAccessToken: encrypted,
    handshakeStatus: 'connected',
    selectedAdAccountId: 'act_1416124059911929',
  });

  let responseData = null;
  const mockReq = {
    body: {
      workspaceId,
      toolName: 'upload_sheet_rows_to_meta_ads',
      toolArgs: {
        worksheetTitle: 'Direct Tab',
        startRow: 2,
        endRow: 2,
      },
    },
  };

  const mockRes = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
      return this;
    },
  };

  await executeToolDirect(mockReq, mockRes);

  assert.ok(responseData, 'Response data must be returned');
  assert.equal(responseData.success, true);
  assert.ok(responseData.result, 'Execution result should be returned');
});
