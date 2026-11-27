import test from 'node:test';
import assert from 'node:assert/strict';

import {
  META_ATTRIBUTION_OPTIONS,
  META_ATTRIBUTION_SPEC_MAP,
  resolveAttributionKey,
  resolveAttributionSpec,
  resolveAttributionBadge,
} from '../src/config/metaPerformanceGoals.config.js';
import {
  buildAgentContextFromGraph,
  formatAiContextMarkdown,
} from '../src/Services/contextCompiler.js';
import {
  compileMetaAdSetPayload,
} from '../src/Services/metaAdPayloadBuilder.js';
import {
  CANVAS_ENGINE_ANTHROPIC_TOOLS,
  executeGetAdChannelContext,
  executeCreateMetaAdSet,
} from '../src/Services/canvasToolExecutor.js';

test('1. Shared Attribution Mapping Table & Helper Verification', () => {
  assert.equal(META_ATTRIBUTION_OPTIONS.length, 5);

  const expectedMappings = {
    '7d_click_1d_view': {
      badge: '⏱️ 7d+1dv',
      spec: [
        { event_type: 'CLICK_THROUGH', window_days: 7 },
        { event_type: 'VIEW_THROUGH', window_days: 1 },
      ],
    },
    '7d_click_1d_view_1d_ev': {
      badge: '⏱️ 7d+1dv+1de',
      spec: [
        { event_type: 'CLICK_THROUGH', window_days: 7 },
        { event_type: 'VIEW_THROUGH', window_days: 1 },
        { event_type: 'ENGAGED_VIDEO_VIEW', window_days: 1 },
      ],
    },
    '7d_click': {
      badge: '⏱️ 7d',
      spec: [
        { event_type: 'CLICK_THROUGH', window_days: 7 },
      ],
    },
    '1d_click': {
      badge: '⏱️ 1d',
      spec: [
        { event_type: 'CLICK_THROUGH', window_days: 1 },
      ],
    },
    '1d_click_1d_view': {
      badge: '⏱️ 1d+1dv',
      spec: [
        { event_type: 'CLICK_THROUGH', window_days: 1 },
        { event_type: 'VIEW_THROUGH', window_days: 1 },
      ],
    },
  };

  for (const [key, expected] of Object.entries(expectedMappings)) {
    assert.ok(META_ATTRIBUTION_SPEC_MAP[key], `Key ${key} must exist in spec map`);
    assert.deepEqual(resolveAttributionSpec(key), expected.spec);
    assert.equal(resolveAttributionBadge(key), expected.badge);
    assert.equal(resolveAttributionKey(key), key);
  }

  // Fallback defaults strictly to 7d_click_1d_view, never 1d_click
  assert.equal(resolveAttributionKey(null), '7d_click_1d_view');
  assert.equal(resolveAttributionKey(''), '7d_click_1d_view');
  assert.equal(resolveAttributionKey('unknown_window'), '7d_click_1d_view');
  assert.deepEqual(resolveAttributionSpec('unknown_window'), expectedMappings['7d_click_1d_view'].spec);
});

test('2. Backend Context Compiler parses attributionSetting and compiles ACTIVE_AI_CONTEXT_LAYER', () => {
  const dummyCanvasGraph = {
    workspaceId: 'test_ws_attr',
    businessUnitNode: {
      id: 'bu_attr_1',
      type: 'business_unit',
      data: { unitName: 'Attribution Test Brand', currency: 'INR' },
    },
    nodes: [
      {
        id: 'bu_attr_1',
        type: 'business_unit',
        data: { unitName: 'Attribution Test Brand', currency: 'INR' },
      },
      {
        id: 'ad_channel_attr',
        type: 'ad_channel',
        businessUnitId: 'bu_attr_1',
        data: {
          ad_account_id: 'act_1405197426806546',
          account_name: 'Main Brand Meta Account',
          performance_goal_key: 'WEBSITE_CONVERSIONS',
          attributionSetting: '7d_click_1d_view_1d_ev',
          attribution_setting: '7d_click_1d_view_1d_ev',
        },
      },
    ],
    edges: [],
  };

  const compiled = buildAgentContextFromGraph(dummyCanvasGraph);

  assert.ok(compiled.activeAiContextLayer);
  assert.equal(compiled.activeAiContextLayer.attribution_setting, '7d_click_1d_view_1d_ev');
  assert.equal(compiled.activeAiContextLayer.attributionSetting, '7d_click_1d_view_1d_ev');
  assert.deepEqual(compiled.activeAiContextLayer.attribution_spec, [
    { event_type: 'CLICK_THROUGH', window_days: 7 },
    { event_type: 'VIEW_THROUGH', window_days: 1 },
    { event_type: 'ENGAGED_VIDEO_VIEW', window_days: 1 },
  ]);

  // Verify Markdown context includes locked attribution setting and rule
  assert.ok(compiled.aiPromptContextBlock.includes('Locked Attribution Setting: [7d_click_1d_view_1d_ev]'));
  assert.ok(compiled.aiPromptContextBlock.includes('CRITICAL ATTRIBUTION RULE:'));
  assert.ok(compiled.aiPromptContextBlock.includes('Never omit `attribution_spec` and never fall back to `1-day click`'));
});

test('3. Meta Ad Set Payload Builder injects attribution_spec directly into Graph API payload', () => {
  const compiledAdSet = compileMetaAdSetPayload({
    campaignId: 'camp_123',
    name: 'Test Ad Set - Value Optimization',
    performance_goal_key: 'WEBSITE_CONVERSION_VALUE',
    attributionSetting: '7d_click_1d_view_1d_ev',
  });

  assert.equal(compiledAdSet.effectiveGoal, 'VALUE');
  assert.equal(compiledAdSet.attribution_setting, '7d_click_1d_view_1d_ev');
  assert.deepEqual(compiledAdSet.payload.attribution_spec, [
    { event_type: 'CLICK_THROUGH', window_days: 7 },
    { event_type: 'VIEW_THROUGH', window_days: 1 },
    { event_type: 'ENGAGED_VIDEO_VIEW', window_days: 1 },
  ]);

  // When explicitly 1d_click is selected
  const compiled1d = compileMetaAdSetPayload({
    campaignId: 'camp_456',
    name: 'Test Ad Set - 1d click',
    attributionSetting: '1d_click',
  });
  assert.deepEqual(compiled1d.payload.attribution_spec, [
    { event_type: 'CLICK_THROUGH', window_days: 1 },
  ]);
});

test('4. Agent Tool Schema create_meta_ad_set includes attribution fields', () => {
  const createAdSetTool = CANVAS_ENGINE_ANTHROPIC_TOOLS.find((t) => t.name === 'create_meta_ad_set');
  assert.ok(createAdSetTool, 'create_meta_ad_set tool must be registered in CANVAS_ENGINE_ANTHROPIC_TOOLS');

  const props = createAdSetTool.input_schema.properties;
  assert.ok(props.attributionSetting, 'Must accept attributionSetting');
  assert.ok(props.attribution_setting, 'Must accept attribution_setting');
  assert.ok(props.attribution_spec, 'Must accept attribution_spec');
  assert.equal(props.attribution_spec.type, 'array');
});

test('5. executeGetAdChannelContext returns attribution settings and specs', async () => {
  const mockGraph = {
    nodes: [
      {
        id: 'ad_channel_node_1',
        type: 'ad_channel',
        data: {
          ad_account_id: 'act_1405197426806546',
          performance_goal_key: 'WEBSITE_CONVERSIONS',
          attributionSetting: '7d_click',
        },
      },
    ],
  };

  const res = await executeGetAdChannelContext({ canvasGraph: mockGraph });
  assert.equal(res.success, true);
  assert.equal(res.primaryChannel.attributionSetting, '7d_click');
  assert.deepEqual(res.primaryChannel.attribution_spec, [
    { event_type: 'CLICK_THROUGH', window_days: 7 },
  ]);
});

test('6. executeCreateMetaAdSet resolves attribution_spec verbatim from active context', async () => {
  const mockGraph = {
    nodes: [
      {
        id: 'ad_channel_node_1',
        type: 'ad_channel',
        data: {
          ad_account_id: 'act_1405197426806546',
          performance_goal_key: 'WEBSITE_CONVERSIONS',
          attributionSetting: '7d_click_1d_view_1d_ev',
        },
      },
    ],
  };

  const res = await executeCreateMetaAdSet({
    canvasGraph: mockGraph,
    input: {
      campaign_id: 'camp_test_attr',
      name: 'AdSet with Attribution Spec',
    },
  });

  assert.equal(res.success, true);
  assert.equal(res.attributionSetting, '7d_click_1d_view_1d_ev');
  assert.deepEqual(res.attribution_spec, [
    { event_type: 'CLICK_THROUGH', window_days: 7 },
    { event_type: 'VIEW_THROUGH', window_days: 1 },
    { event_type: 'ENGAGED_VIDEO_VIEW', window_days: 1 },
  ]);
});

test('7. patchAdSetAttributionSpec Graph API safety net handles verification/patching', async () => {
  const { patchAdSetAttributionSpec } = await import('../src/Services/metaAdPayloadBuilder.js');

  // Skips safely if arguments are missing
  const resSkipped = await patchAdSetAttributionSpec({ adSetId: null, attributionSpec: [], accessToken: '' });
  assert.equal(resSkipped.skipped, true);

  // Formats and targets Graph API with correct spec
  const res = await patchAdSetAttributionSpec({
    adSetId: '2381234567890123',
    attributionSpec: [
      { event_type: 'CLICK_THROUGH', window_days: 7 },
      { event_type: 'VIEW_THROUGH', window_days: 1 },
      { event_type: 'ENGAGED_VIDEO_VIEW', window_days: 1 },
    ],
    accessToken: 'test_fake_token',
  });
  assert.equal(res.success, false);
  assert.equal(res.adSetId, '2381234567890123');
});
