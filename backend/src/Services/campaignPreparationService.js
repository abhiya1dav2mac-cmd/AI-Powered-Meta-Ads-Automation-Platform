import {
  META_PERFORMANCE_GOAL_MAP,
  resolvePerformanceGoalKey,
  resolveAttributionKey,
  resolveAttributionSpec,
} from '../config/metaPerformanceGoals.config.js';

/**
 * Prepares campaign launch parameters with Zero-Downgrade ODAX v21.0 compliance.
 * Dynamically resolves legacy strings and preserves VALUE.
 */
export function prepareCampaignParameters(channelOrNodeData = {}, funnelStage = {}) {
  const merged = { ...channelOrNodeData, ...funnelStage };

  let perfGoalKey = merged.performance_goal_key;
  let optGoal = merged.optimization_goal;

  // If null or missing, parse funnelEvent or performance_goal_label or name
  if (!perfGoalKey || !optGoal) {
    perfGoalKey = resolvePerformanceGoalKey(merged);
  }

  // Ensure "VALUE" or "ROAS" is never downgraded
  const searchStr = `${merged.funnelEvent || ''} ${merged.performance_goal_label || ''} ${merged.name || ''} ${merged.rawPrompt || ''}`.toUpperCase();
  if (searchStr.includes('VALUE') || searchStr.includes('ROAS')) {
    perfGoalKey = 'WEBSITE_CONVERSION_VALUE';
    optGoal = 'VALUE';
  }

  const goalDef = META_PERFORMANCE_GOAL_MAP[perfGoalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;

  const convLoc =
    merged.conversion_location ||
    merged.destination_type ||
    goalDef.default_conversion_location;

  const campObj = goalDef.campaign_objective;
  const customEventType = goalDef.requires_pixel_or_event
    ? merged.custom_event_type || goalDef.default_custom_event_type || 'PURCHASE'
    : undefined;

  const attributionSetting = resolveAttributionKey(
    merged.attributionSetting || merged.attribution_setting || '7d_click_1d_view'
  );
  const attributionSpec = resolveAttributionSpec(
    Array.isArray(merged.attribution_spec) && merged.attribution_spec.length > 0
      ? merged.attribution_spec
      : attributionSetting
  );

  return {
    perfGoalKey,
    performance_goal_key: perfGoalKey,
    perfGoalLabel: goalDef.label,
    performance_goal_label: goalDef.label,
    optGoal: goalDef.optimization_goal,
    optimization_goal: goalDef.optimization_goal,
    billingEvent: goalDef.billing_event,
    billing_event: goalDef.billing_event,
    campObj,
    campaign_objective: campObj,
    convLoc,
    conversion_location: convLoc,
    destination_type: convLoc,
    customEventType,
    custom_event_type: customEventType,
    requiresPixelOrEvent: goalDef.requires_pixel_or_event,
    requires_pixel_or_event: goalDef.requires_pixel_or_event,
    promotedObjectType: goalDef.promoted_object_type,
    promoted_object_type: goalDef.promoted_object_type,
    attributionSetting,
    attribution_setting: attributionSetting,
    attribution_spec: attributionSpec,
    goalDef,
  };
}
