import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCompactSummary } from '../src/Services/canvasToolExecutor.js';
import { pruneMcpToolsByIntent } from '../src/Services/claudeAgent.js';
import { routeModelForIntent, resolveAnthropicModel } from '../src/utils/anthropicModel.js';
import { handleDirectSheetBatchUpload } from '../src/Controllers/Metamcp.js';
import { updateWorkspaceConnection } from '../src/Services/connectionStore.js';
import { encryptToken } from '../src/Services/metaOauth.js';

test('1. formatCompactSummary returns compact JSON < 500 chars with only essential IDs and no raw payloads', () => {
  const verboseResult = {
    success: true,
    tabTitle: 'Tithi Mix',
    lockedAccountId: 'act_1416124059911929',
    campaignId: 'camp_1234567890',
    campaignName: '[Newton AI] Tithi Mix - Purchases',
    adSetId: 'adset_9876543210',
    adSetName: '[Newton AI] Tithi Mix - Set 1 (VALUE)',
    totalUploaded: 4,
    totalRowsProcessed: 4,
    results: [
      {
        sheetRowNumber: 2,
        adName: 'Aura_BoFU_Video_V1',
        campaignId: 'camp_1234567890',
        adSetId: 'adset_9876543210',
        adId: 'ad_22222',
        mediaUrl: 'https://drive.google.com/file/d/123/view',
        status: 'Created on Meta Ads (Strict Row Creative)',
        rawMetaPayload: { id: 'ad_22222', account_id: 'act_1416124059911929', creative: { long_junk: 'a'.repeat(2000) } },
      },
      {
        sheetRowNumber: 3,
        adName: 'Aura_MoFU_Image_V2',
        campaignId: 'camp_1234567890',
        adSetId: 'adset_9876543210',
        adId: 'ad_33333',
        mediaUrl: 'https://drive.google.com/file/d/456/view',
        status: 'Created on Meta Ads',
      },
      {
        sheetRowNumber: 4,
        adName: 'Aura_ToFU_Image_V3',
        campaignId: 'camp_1234567890',
        adSetId: 'adset_9876543210',
        adId: 'ad_44444',
        mediaUrl: 'https://drive.google.com/file/d/789/view',
        status: 'Created on Meta Ads',
      },
      {
        sheetRowNumber: 5,
        adName: 'Aura_Bad_Row_V4',
        campaignId: 'camp_1234567890',
        adSetId: 'adset_9876543210',
        adId: null,
        error: 'Media file download failed: invalid link',
        status: 'Failed: Media file download failed',
      },
    ],
  };

  const compactStr = formatCompactSummary(verboseResult);
  assert.ok(typeof compactStr === 'string', 'Should return a string');
  assert.ok(compactStr.length < 500, `Output must be < 500 chars (was ${compactStr.length})`);

  const parsed = JSON.parse(compactStr);
  assert.equal(parsed.status, 'partial_success');
  assert.equal(parsed.campaignId, 'camp_1234567890');
  assert.equal(parsed.adSetId, 'adset_9876543210');
  assert.equal(parsed.createdAds.length, 3);
  assert.equal(parsed.createdAds[0].row, 2);
  assert.equal(parsed.createdAds[0].adId, 'ad_22222');
  assert.equal(parsed.failedRows.length, 1);
  assert.equal(parsed.failedRows[0].row, 5);

  // Assert raw payload and full sheet data are completely absent
  assert.equal(compactStr.includes('long_junk'), false, 'Raw Meta payloads must not be included');
  assert.equal(compactStr.includes('https://drive.google.com'), false, 'Drive URLs must not bloat LLM context');
});

test('2. pruneMcpToolsByIntent strips heavy 100+ reporting/catalog tools for sheet uploads', () => {
  const fullMockTools = [
    { name: 'create_campaign', inputSchema: {} },
    { name: 'create_adset', inputSchema: {} },
    { name: 'create_ad', inputSchema: {} },
    { name: 'create_adcreative', inputSchema: {} },
    { name: 'get_campaigns', inputSchema: {} },
    { name: 'get_adsets', inputSchema: {} },
    { name: 'get_ads', inputSchema: {} },
    { name: 'get_product_catalogs', inputSchema: {} },
    { name: 'get_ad_studies', inputSchema: {} },
    { name: 'get_ad_rules', inputSchema: {} },
    { name: 'get_insights_breakdowns', inputSchema: {} },
    { name: 'get_pixel_stats', inputSchema: {} },
    { name: 'get_conversion_lift_studies', inputSchema: {} },
  ];

  // Sheet upload intent -> prunes to core creation tools only
  const prunedUpload = pruneMcpToolsByIntent(fullMockTools, 'upload sheet rows 2 to 5 to meta ads');
  assert.ok(prunedUpload.some((t) => t.name === 'create_campaign'));
  assert.ok(prunedUpload.some((t) => t.name === 'create_adset'));
  assert.ok(prunedUpload.some((t) => t.name === 'create_ad'));
  assert.equal(prunedUpload.some((t) => t.name === 'get_product_catalogs'), false);
  assert.equal(prunedUpload.some((t) => t.name === 'get_conversion_lift_studies'), false);
  assert.equal(prunedUpload.some((t) => t.name === 'get_ad_rules'), false);
  assert.ok(prunedUpload.length <= 8, `Pruned tool count should be <= 8 (was ${prunedUpload.length})`);

  // Reporting intent -> includes insights
  const prunedReporting = pruneMcpToolsByIntent(fullMockTools, 'show me insights and spend for this month');
  assert.ok(prunedReporting.some((t) => t.name === 'get_insights_breakdowns'));
});

test('3. routeModelForIntent routes routine tool execution to Haiku and strategy queries to Sonnet', () => {
  // Routine sheet uploads and execution commands -> Haiku
  assert.equal(
    routeModelForIntent('upload rows 2 to 5 from sheet Tithi Mix into Meta Ads'),
    'claude-haiku-5-5'
  );
  assert.equal(
    routeModelForIntent('start batch upload for my creatives'),
    'claude-haiku-5-5'
  );
  assert.equal(
    routeModelForIntent('create adset and ads for this campaign'),
    'claude-haiku-5-5'
  );
  assert.equal(
    routeModelForIntent('get data from worksheet tab'),
    'claude-haiku-5-5'
  );

  // Strategic reasoning, audits, deep dives -> Sonnet
  assert.equal(
    routeModelForIntent('What creative strategy should we recommend for festive season ROAS improvement?'),
    'claude-sonnet-5-5'
  );
  assert.equal(
    routeModelForIntent('Conduct a deep dive audit of our account CPA and budget scaling'),
    'claude-sonnet-5-5'
  );
});

test('4. Zero-token direct execution endpoint POST /api/meta/upload-sheet-batch executes with 0 tokens', async () => {
  const workspaceId = 'test_ws_zero_token';
  const mockToken = 'EAABtest_mock_token_zero_token_999';
  const encrypted = encryptToken(mockToken);

  await updateWorkspaceConnection(workspaceId, {
    encryptedAccessToken: encrypted,
    handshakeStatus: 'connected',
    selectedAdAccountId: 'act_1416124059911929',
  });

  const mockReq = {
    headers: { authorization: `Bearer ${mockToken}` },
    body: {
      workspaceId,
      worksheetTitle: 'NonExistentTabFallback',
      startRow: 2,
      endRow: 2,
    },
  };

  let statusCode = null;
  let jsonResponse = null;

  const mockRes = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      jsonResponse = data;
      return this;
    },
  };

  await handleDirectSheetBatchUpload(mockReq, mockRes);

  assert.equal(statusCode, 200);
  assert.ok(jsonResponse);
  assert.equal(jsonResponse.success, true);
  assert.equal(jsonResponse.tokensUsed, 0, 'Must record 0 LLM tokens used');
});
