import test from 'node:test';
import assert from 'node:assert/strict';

import {
  META_PERFORMANCE_GOAL_MAP,
  CUSTOM_EVENT_TYPE_OPTIONS,
  resolvePerformanceGoalKey,
} from '../src/config/metaPerformanceGoals.config.js';

import {
  prepareCampaignParameters,
} from '../src/Services/campaignPreparationService.js';

import {
  buildPromotedObject,
  compileMetaAdSetPayload,
  truncateToMaxBytes,
} from '../src/Services/metaAdPayloadBuilder.js';

import {
  validateCampaignGoal,
} from '../src/Services/campaignValidator.js';

import {
  buildAgentContextFromGraph,
} from '../src/Services/contextCompiler.js';

test('1. Configuration & Resolution Tests', () => {
  // All 12 ODAX goals exist
  assert.equal(Object.keys(META_PERFORMANCE_GOAL_MAP).length, 12);

  // WEBSITE_CONVERSIONS
  assert.equal(META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS.optimization_goal, 'OFFSITE_CONVERSIONS');
  assert.equal(META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS.campaign_objective, 'OUTCOME_SALES');
  assert.equal(META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS.promoted_object_type, 'PIXEL_EVENT');

  // WEBSITE_CONVERSION_VALUE
  assert.equal(META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSION_VALUE.optimization_goal, 'VALUE');
  assert.equal(META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSION_VALUE.campaign_objective, 'OUTCOME_SALES');
  assert.equal(META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSION_VALUE.promoted_object_type, 'PIXEL_EVENT');

  // APP_INSTALLS
  assert.equal(META_PERFORMANCE_GOAL_MAP.APP_INSTALLS.optimization_goal, 'APP_INSTALLS');
  assert.equal(META_PERFORMANCE_GOAL_MAP.APP_INSTALLS.promoted_object_type, 'APP_INSTALL');
  assert.equal(META_PERFORMANCE_GOAL_MAP.APP_INSTALLS.requires_pixel_or_event, false);

  // LINK_CLICKS
  assert.equal(META_PERFORMANCE_GOAL_MAP.LINK_CLICKS.optimization_goal, 'LINK_CLICKS');
  assert.equal(META_PERFORMANCE_GOAL_MAP.LINK_CLICKS.promoted_object_type, 'NONE');
  assert.equal(META_PERFORMANCE_GOAL_MAP.LINK_CLICKS.requires_pixel_or_event, false);

  // INSTANT_FORM_LEADS
  assert.equal(META_PERFORMANCE_GOAL_MAP.INSTANT_FORM_LEADS.optimization_goal, 'LEAD_GENERATION');
  assert.equal(META_PERFORMANCE_GOAL_MAP.INSTANT_FORM_LEADS.promoted_object_type, 'PAGE_ONLY');

  // THRUPLAY_VIDEO_VIEWS
  assert.equal(META_PERFORMANCE_GOAL_MAP.THRUPLAY_VIDEO_VIEWS.optimization_goal, 'THRUPLAY');
  assert.equal(META_PERFORMANCE_GOAL_MAP.THRUPLAY_VIDEO_VIEWS.promoted_object_type, 'PAGE_ONLY');
});

test('2. Case A: WEBSITE_CONVERSION_VALUE compiles verbatim to VALUE and PIXEL_EVENT', () => {
  const nodeData = {
    performance_goal_key: 'WEBSITE_CONVERSION_VALUE',
    conversion_location: 'WEBSITE',
    custom_event_type: 'PURCHASE',
    pixel_id: '1234567890',
  };

  const params = prepareCampaignParameters(nodeData);
  assert.equal(params.performance_goal_key, 'WEBSITE_CONVERSION_VALUE');
  assert.equal(params.optimization_goal, 'VALUE');
  assert.equal(params.destination_type, 'WEBSITE');
  assert.equal(params.campaign_objective, 'OUTCOME_SALES');
  assert.equal(params.custom_event_type, 'PURCHASE');

  const promotedObj = buildPromotedObject(params.goalDef, {
    pixel_id: '1234567890',
    custom_event_type: 'PURCHASE',
  });

  assert.deepEqual(promotedObj, {
    pixel_id: '1234567890',
    custom_event_type: 'PURCHASE',
  });

  const payload = compileMetaAdSetPayload(params, {
    campaign_id: 'camp_101',
    ad_account_id: 'act_555',
    pixel_id: '1234567890',
    daily_budget: 1500,
  });

  assert.equal(payload.optimization_goal, 'VALUE');
  assert.equal(payload.billing_event, 'IMPRESSIONS');
  assert.equal(payload.destination_type, 'WEBSITE');
  assert.deepEqual(payload.promoted_object, {
    pixel_id: '1234567890',
    custom_event_type: 'PURCHASE',
  });
});

test('3. Case B: APP_INSTALLS compiles without requiring pixel event', () => {
  const nodeData = {
    performance_goal_key: 'APP_INSTALLS',
    conversion_location: 'APP',
    application_id: 'app_99999',
    object_store_url: 'https://apps.apple.com/app/id123456',
  };

  const params = prepareCampaignParameters(nodeData);
  assert.equal(params.performance_goal_key, 'APP_INSTALLS');
  assert.equal(params.optimization_goal, 'APP_INSTALLS');
  assert.equal(params.destination_type, 'APP');
  assert.equal(params.campaign_objective, 'OUTCOME_APP_PROMOTION');
  assert.equal(params.goalDef.requires_pixel_or_event, false);

  const promotedObj = buildPromotedObject(params.goalDef, {
    application_id: 'app_99999',
    object_store_url: 'https://apps.apple.com/app/id123456',
  });

  assert.deepEqual(promotedObj, {
    application_id: 'app_99999',
    object_store_url: 'https://apps.apple.com/app/id123456',
  });

  const payload = compileMetaAdSetPayload(params, {
    campaign_id: 'camp_102',
    ad_account_id: 'act_555',
    application_id: 'app_99999',
    object_store_url: 'https://apps.apple.com/app/id123456',
    daily_budget: 2000,
  });

  assert.equal(payload.optimization_goal, 'APP_INSTALLS');
  assert.equal(payload.destination_type, 'APP');
  assert.deepEqual(payload.promoted_object, {
    application_id: 'app_99999',
    object_store_url: 'https://apps.apple.com/app/id123456',
  });
});

test('4. Case C: LINK_CLICKS compiles without pixel event or promoted_object', () => {
  const nodeData = {
    performance_goal_key: 'LINK_CLICKS',
    conversion_location: 'WEBSITE',
  };

  const params = prepareCampaignParameters(nodeData);
  assert.equal(params.performance_goal_key, 'LINK_CLICKS');
  assert.equal(params.optimization_goal, 'LINK_CLICKS');
  assert.equal(params.destination_type, 'WEBSITE');
  assert.equal(params.campaign_objective, 'OUTCOME_TRAFFIC');

  const promotedObj = buildPromotedObject(params.goalDef, {});
  assert.equal(promotedObj, undefined);

  const payload = compileMetaAdSetPayload(params, {
    campaign_id: 'camp_103',
    ad_account_id: 'act_555',
    daily_budget: 1000,
  });

  assert.equal(payload.optimization_goal, 'LINK_CLICKS');
  assert.equal(payload.destination_type, 'WEBSITE');
  assert.equal(payload.promoted_object, undefined);
});

test('5. Case D: Legacy node with text "Maximize value of conversions (ROAS)" auto-resolves dynamically to VALUE', () => {
  const legacyNodeData = {
    funnelEvent: 'Maximize value of conversions (ROAS)',
  };

  const resolvedKey = resolvePerformanceGoalKey(legacyNodeData);
  assert.equal(resolvedKey, 'WEBSITE_CONVERSION_VALUE');

  const params = prepareCampaignParameters(legacyNodeData);
  assert.equal(params.performance_goal_key, 'WEBSITE_CONVERSION_VALUE');
  assert.equal(params.optimization_goal, 'VALUE');
  assert.equal(params.campaign_objective, 'OUTCOME_SALES');
  assert.equal(params.destination_type, 'WEBSITE');

  // Verify validateCampaignGoal does NOT downgrade VALUE
  const validated = validateCampaignGoal(params);
  assert.equal(validated.optimization_goal, 'VALUE');
  assert.equal(validated.downgraded, false);
});

test('6. Zero-Downgrade Validator test', () => {
  const valueGoal = { optimization_goal: 'VALUE' };
  const validated = validateCampaignGoal(valueGoal);
  assert.equal(validated.optimization_goal, 'VALUE');
  assert.equal(validated.downgraded, false);
});

test('7. Context Compiler compiles ACTIVE_AI_CONTEXT_LAYER verbatim', () => {
  const mockCanvasData = {
    nodes: [
      {
        id: 'node_channel_1',
        type: 'ad_channel',
        data: {
          label: 'Meta Ads: Aura Luxe',
          performance_goal_key: 'WEBSITE_CONVERSION_VALUE',
          optimization_goal: 'VALUE',
          destination_type: 'WEBSITE',
          campaign_objective: 'OUTCOME_SALES',
          custom_event_type: 'PURCHASE',
          ad_account_id: 'act_1405197426806546',
          funnels: [
            {
              funnel_id: 'stage_bofu_1',
              name: 'BoFU Retargeting',
              optimization_goal: 'VALUE',
              destination_type: 'WEBSITE',
              custom_event_type: 'PURCHASE',
            },
          ],
        },
      },
    ],
    edges: [],
  };

  const compiled = buildAgentContextFromGraph(mockCanvasData);
  assert.ok(compiled);
  assert.ok(compiled.activeAiContextLayer);
  assert.equal(compiled.activeAiContextLayer.channel?.performance_goal_key, 'WEBSITE_CONVERSION_VALUE');
  assert.equal(compiled.activeAiContextLayer.channel?.optimization_goal, 'VALUE');
  assert.equal(compiled.activeAiContextLayer.channel?.destination_type, 'WEBSITE');
  assert.equal(compiled.activeAiContextLayer.channel?.campaign_objective, 'OUTCOME_SALES');
  assert.equal(compiled.activeAiContextLayer.channel?.custom_event_type, 'PURCHASE');
});

test('8. Utf8 Byte Truncation Utility Test', () => {
  const longName = '🚀'.repeat(40); // Each rocket emoji is 4 bytes = 160 bytes
  const truncated = truncateToMaxBytes(longName, 100);
  assert.ok(Buffer.byteLength(truncated, 'utf8') <= 100);
});
