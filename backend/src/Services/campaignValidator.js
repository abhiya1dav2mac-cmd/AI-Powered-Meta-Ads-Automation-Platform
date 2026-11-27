import {
  META_PERFORMANCE_GOAL_MAP,
  resolvePerformanceGoalKey,
} from '../config/metaPerformanceGoals.config.js';

/**
 * Campaign Validator (Zero-Downgrade Rule)
 * Inspects contextNodeData?.funnelEvent and contextNodeData?.performance_goal_label.
 * DO NOT downgrade VALUE to OFFSITE_CONVERSIONS based on isBusinessVerified. Retain VALUE verbatim.
 */
export function validateCampaignGoal(args = {}) {
  const contextNodeData = args?.contextNodeData || (args?.optimization_goal || args?.funnelEvent ? args : {});
  const userSelectedGoal = args?.userSelectedGoal || args?.performance_goal_key || null;

  const goalKey = resolvePerformanceGoalKey(userSelectedGoal || contextNodeData);
  const goalDef = META_PERFORMANCE_GOAL_MAP[goalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;

  // STRICT ZERO-DOWNGADE RULE:
  // Even if isBusinessVerified is false, retain VALUE verbatim.
  // Only Meta API error subcode 2446146 at runtime will trigger an auto-retry fallback.
  const finalOptGoal = goalDef.optimization_goal;

  return {
    isValid: true,
    goalKey,
    performance_goal_key: goalKey,
    goalLabel: goalDef.label,
    performance_goal_label: goalDef.label,
    optimizationGoal: finalOptGoal,
    optimization_goal: finalOptGoal,
    billingEvent: goalDef.billing_event,
    billing_event: goalDef.billing_event,
    campaignObjective: goalDef.campaign_objective,
    campaign_objective: goalDef.campaign_objective,
    requiresPixelOrEvent: goalDef.requires_pixel_or_event,
    requires_pixel_or_event: goalDef.requires_pixel_or_event,
    isDowngraded: false,
    downgraded: false,
  };
}
