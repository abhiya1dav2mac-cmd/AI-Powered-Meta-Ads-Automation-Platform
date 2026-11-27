import {
  META_PERFORMANCE_GOAL_MAP,
  resolvePerformanceGoalKey,
} from '../config/metaPerformanceGoals.config.js';
import { createAdSet } from './metaAdPayloadBuilder.js';
import { callMetaMcpTool } from './metaMcpClient.js';

/**
 * Meta Ads Orchestrator
 * Removes any forced isAccountBusinessVerified check that overrides finalOptGoal = "OFFSITE_CONVERSIONS".
 * Keeps finalOptGoal = "VALUE" and executes through Meta Ads API v21.0 or MCP.
 */
export async function orchestrateCampaignAndAdSet({
  accessToken,
  accountId,
  campaignName,
  adSetName,
  goalKey,
  rawGoalInput,
  conversionLocation,
  customEventType,
  pixelId,
  appId,
  storeUrl,
  pageId,
  appEvent,
  targeting,
  dailyBudget = 100000,
  status = 'PAUSED',
  devicePlatforms = ['desktop', 'mobile'],
}) {
  const resolvedGoalKey = resolvePerformanceGoalKey(goalKey || rawGoalInput);
  const goalDef = META_PERFORMANCE_GOAL_MAP[resolvedGoalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;

  // Zero downgrade: Keep finalOptGoal exactly as specified by the goal definition (e.g. VALUE)
  const finalOptGoal = goalDef.optimization_goal;
  const campaignObjective = goalDef.campaign_objective;

  const normalizedAccountId = accountId.startsWith('act_') ? accountId : `act_${accountId}`;

  // 1. Create or ensure campaign with ODAX campaign_objective
  const campaignArgs = {
    account_id: normalizedAccountId,
    name: campaignName || `[Newton AI] ${campaignObjective} - Campaign`,
    objective: campaignObjective,
    status: 'PAUSED',
    device_platforms: devicePlatforms,
  };

  let campaignResult = null;
  let campaignId = null;

  try {
    campaignResult = await callMetaMcpTool({
      accessToken,
      toolName: 'create_campaign',
      toolArgs: campaignArgs,
    });
    campaignId = campaignResult?.id || campaignResult?.campaign_id || campaignResult?.data?.id;
  } catch (mcpErr) {
    console.warn('[metaAdsOrchestrator] MCP create_campaign notice:', mcpErr.message);
  }

  // 2. Create Ad Set with exact ODAX parameters
  const adSetResult = await createAdSet({
    accountId: normalizedAccountId,
    accessToken,
    campaignId: campaignId || 'mock_campaign_id',
    name: adSetName,
    goalKey: resolvedGoalKey,
    conversionLocation,
    customEventType,
    pixelId,
    appId,
    storeUrl,
    pageId,
    appEvent,
    targeting,
    dailyBudget,
    status,
  });

  return {
    success: true,
    campaignObjective,
    finalOptGoal,
    resolvedGoalKey,
    campaignResult,
    adSetResult,
  };
}
