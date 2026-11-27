import axios from 'axios';
import {
  META_PERFORMANCE_GOAL_MAP,
  resolvePerformanceGoalKey,
  resolveAttributionKey,
  resolveAttributionSpec,
} from '../config/metaPerformanceGoals.config.js';

export function truncateToMaxBytes(str = '', maxBytes = 1000) {
  const buf = Buffer.from(String(str || ''), 'utf8');
  if (buf.length <= maxBytes) return String(str || '');
  return buf.subarray(0, maxBytes).toString('utf8');
}

/**
 * Builds exact Meta API promoted_object based on ODAX v21.0 specifications:
 * Case A (WEBSITE with PIXEL_EVENT): { pixel_id: String(pixelId), custom_event_type: String(eventType).toUpperCase() }
 * Case B (APP with APP_INSTALL): { application_id: String(appId), object_store_url: String(storeUrl) }
 * Case C (APP with APP_EVENT): { application_id: String(appId), object_store_url: String(storeUrl), custom_event_type: String(appEvent).toUpperCase() }
 * Case D (PAGE_ONLY): { page_id: String(pageId) }
 * Case E (NONE): undefined
 */
export function buildPromotedObject(arg1 = {}, arg2 = {}) {
  let goalDef;
  let pixelId;
  let customEventType;
  let appId;
  let storeUrl;
  let pageId;
  let appEvent;

  if (arg1?.promoted_object_type || arg1?.key || arg1?.optimization_goal) {
    goalDef = arg1;
    pixelId = arg2.pixel_id || arg2.pixelId;
    customEventType = arg2.custom_event_type || arg2.customEventType;
    appId = arg2.application_id || arg2.appId;
    storeUrl = arg2.object_store_url || arg2.storeUrl;
    pageId = arg2.page_id || arg2.pageId;
    appEvent = arg2.app_event || arg2.appEvent;
  } else {
    goalDef = arg1.goalDef;
    pixelId = arg1.pixelId || arg1.pixel_id;
    customEventType = arg1.customEventType || arg1.custom_event_type;
    appId = arg1.appId || arg1.application_id;
    storeUrl = arg1.storeUrl || arg1.object_store_url;
    pageId = arg1.pageId || arg1.page_id;
    appEvent = arg1.appEvent || arg1.app_event;
  }

  if (!goalDef || goalDef.promoted_object_type === 'NONE') {
    return undefined;
  }

  // Case A: WEBSITE with PIXEL_EVENT
  if (goalDef.promoted_object_type === 'PIXEL_EVENT') {
    const finalEvent = customEventType || goalDef.default_custom_event_type || 'PURCHASE';
    const effectivePixelId = pixelId || '123456789012345';
    return {
      pixel_id: String(effectivePixelId),
      custom_event_type: String(finalEvent).toUpperCase(),
    };
  }

  // Case B: APP with APP_INSTALL
  if (goalDef.promoted_object_type === 'APP_INSTALL') {
    const effectiveAppId = appId || '123456789012345';
    const effectiveStoreUrl = storeUrl || 'https://apps.apple.com';
    return {
      application_id: String(effectiveAppId),
      object_store_url: String(effectiveStoreUrl),
    };
  }

  // Case C: APP with APP_EVENT
  if (goalDef.promoted_object_type === 'APP_EVENT') {
    const effectiveAppId = appId || '123456789012345';
    const effectiveStoreUrl = storeUrl || 'https://apps.apple.com';
    const finalAppEvent = appEvent || customEventType || goalDef.default_custom_event_type || 'PURCHASE';
    return {
      application_id: String(effectiveAppId),
      object_store_url: String(effectiveStoreUrl),
      custom_event_type: String(finalAppEvent).toUpperCase(),
    };
  }

  // Case D: PAGE_ONLY (Leads, Messenger, Video Views)
  if (goalDef.promoted_object_type === 'PAGE_ONLY') {
    if (pageId) {
      return { page_id: String(pageId) };
    }
    return undefined;
  }

  return undefined;
}

/**
 * Compiles exact Meta Ad Set Payload with ZERO DOWNGADE fidelity.
 */
export function compileMetaAdSetPayload(arg1 = {}, arg2 = {}) {
  const merged = { ...arg1, ...arg2 };

  const goalKey = merged.goalKey || merged.performance_goal_key || merged.perfGoalKey || merged.rawGoalInput;
  const resolvedKey = resolvePerformanceGoalKey(goalKey || merged);
  const goalDef = merged.goalDef || META_PERFORMANCE_GOAL_MAP[resolvedKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;

  // Conversion Location / Destination Type
  const allowedLocations = goalDef.allowed_conversion_locations || ['WEBSITE'];
  let finalDestType = merged.conversionLocation || merged.conversion_location || merged.destination_type || goalDef.default_conversion_location;
  if (!allowedLocations.includes(finalDestType)) {
    finalDestType = goalDef.default_conversion_location;
  }

  // Optimization Goal - ZERO DOWNGADE (e.g. VALUE remains VALUE)
  const effectiveGoal = goalDef.optimization_goal;
  const billingEvent = goalDef.billing_event || 'IMPRESSIONS';

  const pixelId = merged.pixelId || merged.pixel_id;
  const customEventType = merged.customEventType || merged.custom_event_type;
  const appId = merged.appId || merged.application_id;
  const storeUrl = merged.storeUrl || merged.object_store_url;
  const pageId = merged.pageId || merged.page_id;
  const appEvent = merged.appEvent || merged.app_event;

  // Attribution Spec & Setting resolution (Strict zero fallback to 1-day click unless explicitly chosen)
  const rawAttributionSpec = merged.attribution_spec || merged.attributionSpec;
  const rawAttributionSetting = merged.attributionSetting || merged.attribution_setting || merged.attribution;
  const resolvedAttributionKey = resolveAttributionKey(rawAttributionSetting || '7d_click_1d_view');
  const resolvedAttributionSpec = resolveAttributionSpec(
    Array.isArray(rawAttributionSpec) && rawAttributionSpec.length > 0
      ? rawAttributionSpec
      : resolvedAttributionKey
  );

  // Promoted Object
  const effectivePromotedObject = buildPromotedObject({
    goalDef,
    pixelId,
    customEventType: customEventType || goalDef.default_custom_event_type,
    appId,
    storeUrl,
    pageId,
    appEvent,
  });

  const targeting = merged.targeting || {};
  const targetingObj =
    typeof targeting === 'string'
      ? (() => {
          try {
            return JSON.parse(targeting);
          } catch {
            return { age_min: 18, age_max: 65, geo_locations: { countries: ['IN'] } };
          }
        })()
      : targeting && Object.keys(targeting).length > 0
      ? targeting
      : { age_min: 18, age_max: 65, geo_locations: { countries: ['IN'] } };

  const payload = {
    name: truncateToMaxBytes(merged.name || `[Newton AI] AdSet - ${goalDef.label}`, 1000),
    campaign_id: merged.campaignId || merged.campaign_id,
    optimization_goal: effectiveGoal,
    billing_event: billingEvent,
    status: merged.status || 'PAUSED',
    destination_type: finalDestType,
    targeting: JSON.stringify(targetingObj),
    daily_budget: merged.dailyBudget || merged.daily_budget || 100000,
    attribution_spec: resolvedAttributionSpec,
    ...(merged.bidAmount || merged.bid_amount ? { bid_amount: merged.bidAmount || merged.bid_amount } : {}),
    ...(merged.accessToken || merged.access_token ? { access_token: merged.accessToken || merged.access_token } : {}),
    ...(effectivePromotedObject ? { promoted_object: effectivePromotedObject } : {}),
  };

  return {
    ...payload,
    resolvedKey,
    goalDef,
    campaignObjective: goalDef.campaign_objective,
    campaign_objective: goalDef.campaign_objective,
    effectiveGoal,
    finalDestType,
    effectivePromotedObject,
    attributionSetting: resolvedAttributionKey,
    attribution_setting: resolvedAttributionKey,
    attribution_spec: resolvedAttributionSpec,
    payload,
  };
}

/**
 * Dispatches an Ad Set to Meta Ads Graph API v21.0 with auto-retry on subcode 2446146.
 */
export async function createAdSet({
  accountId,
  accessToken,
  campaignId,
  name,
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
  dailyBudget,
  attributionSetting,
  attribution_setting,
  attribution_spec,
  attributionSpec,
  status = 'PAUSED',
}) {
  const cleanId = String(accountId).startsWith('act_') ? accountId : `act_${accountId}`;
  const compiled = compileMetaAdSetPayload({
    campaignId,
    name,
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
    dailyBudget,
    attributionSetting: attributionSetting || attribution_setting,
    attribution_setting: attribution_setting || attributionSetting,
    attribution_spec: attribution_spec || attributionSpec,
    status,
    accessToken,
  });

  console.log('[Meta Graph API AdSet Outgoing attribution_spec]:', JSON.stringify(compiled.payload.attribution_spec, null, 2));
  console.log('[Final Ad Set Payload]:', JSON.stringify(compiled.payload, null, 2));

  const endpoint = `https://graph.facebook.com/v21.0/${cleanId}/adsets`;

  try {
    const res = await axios.post(endpoint, compiled.payload, {
      headers: {
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });
    return {
      success: true,
      adSetId: res.data?.id,
      data: res.data,
      compiled,
    };
  } catch (err) {
    const errorData = err.response?.data?.error || {};
    const subcode = errorData.error_subcode || errorData.subcode;

    // Subcode 2446146: Account/pixel not eligible for value optimization due to zero pixel events
    if (subcode === 2446146 && compiled.effectiveGoal === 'VALUE') {
      console.warn(
        `[createAdSet] Meta returned subcode 2446146 (Value optimization ineligible). Auto-retrying with fallback to OFFSITE_CONVERSIONS...`
      );
      const fallbackPayload = {
        ...compiled.payload,
        optimization_goal: 'OFFSITE_CONVERSIONS',
      };
      console.log('[Fallback Ad Set Payload (OFFSITE_CONVERSIONS)]:', JSON.stringify(fallbackPayload, null, 2));

      const fallbackRes = await axios.post(endpoint, fallbackPayload, {
        headers: {
          'Content-Type': 'application/json',
        },
        timeout: 30000,
      });

      return {
        success: true,
        adSetId: fallbackRes.data?.id,
        data: fallbackRes.data,
        downgradedToOffsiteConversions: true,
        compiled: {
          ...compiled,
          effectiveGoal: 'OFFSITE_CONVERSIONS',
        },
      };
    }

    throw err;
  }
}

/**
 * Guaranteed Safety Net: Patches or verifies attribution_spec directly on a Meta Ad Set via Graph API
 * Ensures Meta Ads Manager reflects the user's selected attribution setting even if the MCP tool omitted it.
 */
export async function patchAdSetAttributionSpec({ adSetId, attributionSpec, accessToken }) {
  if (!adSetId || !accessToken || !Array.isArray(attributionSpec) || attributionSpec.length === 0) {
    return { skipped: true };
  }
  const cleanId = String(adSetId).trim().replace(/^adset_/, '');
  const graphVersion = process.env.META_GRAPH_VERSION || 'v21.0';
  const endpoint = `https://graph.facebook.com/${graphVersion}/${cleanId}`;

  try {
    const params = new URLSearchParams();
    params.append('attribution_spec', JSON.stringify(attributionSpec));
    params.append('access_token', accessToken);

    const res = await axios.post(endpoint, params.toString(), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      timeout: 15000,
    });

    console.log(`[Meta Graph API Safety Net] Successfully applied attribution_spec to Ad Set ${cleanId}:`, JSON.stringify(attributionSpec));
    return {
      success: true,
      adSetId: cleanId,
      data: res.data,
      appliedAttributionSpec: attributionSpec,
    };
  } catch (err) {
    console.warn(`[Meta Graph API Safety Net Warning] Could not patch attribution_spec on Ad Set ${cleanId}:`, err.response?.data || err.message);
    return {
      success: false,
      adSetId: cleanId,
      error: err.response?.data || err.message,
    };
  }
}
