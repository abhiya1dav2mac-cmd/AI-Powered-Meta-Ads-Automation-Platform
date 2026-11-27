export const META_PERFORMANCE_GOAL_MAP = {
  WEBSITE_CONVERSIONS: {
    key: "WEBSITE_CONVERSIONS",
    label: "Maximize number of conversions (Website)",
    optimization_goal: "OFFSITE_CONVERSIONS",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_SALES",
    allowed_conversion_locations: ["WEBSITE", "WEBSITE_AND_APP"],
    default_conversion_location: "WEBSITE",
    requires_pixel_or_event: true,
    default_custom_event_type: "PURCHASE",
    promoted_object_type: "PIXEL_EVENT"
  },
  WEBSITE_CONVERSION_VALUE: {
    key: "WEBSITE_CONVERSION_VALUE",
    label: "Maximize value of conversions (ROAS)",
    optimization_goal: "VALUE",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_SALES",
    allowed_conversion_locations: ["WEBSITE", "WEBSITE_AND_APP"],
    default_conversion_location: "WEBSITE",
    requires_pixel_or_event: true,
    default_custom_event_type: "PURCHASE",
    promoted_object_type: "PIXEL_EVENT"
  },
  LANDING_PAGE_VIEWS: {
    key: "LANDING_PAGE_VIEWS",
    label: "Maximize number of landing page views",
    optimization_goal: "LANDING_PAGE_VIEWS",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_TRAFFIC",
    allowed_conversion_locations: ["WEBSITE"],
    default_conversion_location: "WEBSITE",
    requires_pixel_or_event: false,
    promoted_object_type: "NONE"
  },
  LINK_CLICKS: {
    key: "LINK_CLICKS",
    label: "Maximize number of link clicks (Traffic)",
    optimization_goal: "LINK_CLICKS",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_TRAFFIC",
    allowed_conversion_locations: ["WEBSITE"],
    default_conversion_location: "WEBSITE",
    requires_pixel_or_event: false,
    promoted_object_type: "NONE"
  },
  APP_INSTALLS: {
    key: "APP_INSTALLS",
    label: "Maximize number of app installs",
    optimization_goal: "APP_INSTALLS",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_APP_PROMOTION",
    allowed_conversion_locations: ["APP"],
    default_conversion_location: "APP",
    requires_pixel_or_event: false,
    promoted_object_type: "APP_INSTALL"
  },
  APP_EVENTS: {
    key: "APP_EVENTS",
    label: "Maximize in-app events",
    optimization_goal: "OFFSITE_CONVERSIONS",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_APP_PROMOTION",
    allowed_conversion_locations: ["APP"],
    default_conversion_location: "APP",
    requires_pixel_or_event: true,
    default_custom_event_type: "PURCHASE",
    promoted_object_type: "APP_EVENT"
  },
  INSTANT_FORM_LEADS: {
    key: "INSTANT_FORM_LEADS",
    label: "Maximize number of leads (Instant Forms)",
    optimization_goal: "LEAD_GENERATION",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_LEADS",
    allowed_conversion_locations: ["ON_AD"],
    default_conversion_location: "ON_AD",
    requires_pixel_or_event: false,
    promoted_object_type: "PAGE_ONLY"
  },
  WEBSITE_LEADS: {
    key: "WEBSITE_LEADS",
    label: "Maximize website leads (Pixel)",
    optimization_goal: "OFFSITE_CONVERSIONS",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_LEADS",
    allowed_conversion_locations: ["WEBSITE"],
    default_conversion_location: "WEBSITE",
    requires_pixel_or_event: true,
    default_custom_event_type: "LEAD",
    promoted_object_type: "PIXEL_EVENT"
  },
  MESSAGING_CONVERSATIONS: {
    key: "MESSAGING_CONVERSATIONS",
    label: "Maximize number of conversations (WhatsApp/Messenger/IG)",
    optimization_goal: "CONVERSATIONS",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_ENGAGEMENT",
    allowed_conversion_locations: ["MESSAGING_APPS"],
    default_conversion_location: "MESSAGING_APPS",
    requires_pixel_or_event: false,
    promoted_object_type: "PAGE_ONLY"
  },
  THRUPLAY_VIDEO_VIEWS: {
    key: "THRUPLAY_VIDEO_VIEWS",
    label: "Maximize ThruPlay video views",
    optimization_goal: "THRUPLAY",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_ENGAGEMENT",
    allowed_conversion_locations: ["ON_VIDEO"],
    default_conversion_location: "ON_VIDEO",
    requires_pixel_or_event: false,
    promoted_object_type: "PAGE_ONLY"
  },
  REACH: {
    key: "REACH",
    label: "Maximize reach of ads",
    optimization_goal: "REACH",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_AWARENESS",
    allowed_conversion_locations: ["WEBSITE"],
    default_conversion_location: "WEBSITE",
    requires_pixel_or_event: false,
    promoted_object_type: "NONE"
  },
  IMPRESSIONS: {
    key: "IMPRESSIONS",
    label: "Maximize number of impressions",
    optimization_goal: "IMPRESSIONS",
    billing_event: "IMPRESSIONS",
    campaign_objective: "OUTCOME_AWARENESS",
    allowed_conversion_locations: ["WEBSITE"],
    default_conversion_location: "WEBSITE",
    requires_pixel_or_event: false,
    promoted_object_type: "NONE"
  }
};

export const CUSTOM_EVENT_TYPE_OPTIONS = [
  'PURCHASE',
  'LEAD',
  'ADD_TO_CART',
  'INITIATE_CHECKOUT',
  'VIEW_CONTENT',
  'COMPLETE_REGISTRATION',
  'CONTACT',
  'CUSTOMIZE_PRODUCT',
  'DONATE',
  'FIND_LOCATION',
  'SCHEDULE',
  'SEARCH',
  'START_TRIAL',
  'SUBMIT_APPLICATION',
  'SUBSCRIBE'
];

export const CONVERSION_LOCATION_LABELS = {
  WEBSITE: 'Website',
  WEBSITE_AND_APP: 'Website & App',
  APP: 'App',
  ON_AD: 'Instant Forms (On Ad)',
  MESSAGING_APPS: 'Messaging Apps',
  ON_VIDEO: 'On Video'
};

/**
 * Intelligent Goal Resolver:
 * Inspects a node's data or legacy string and resolves to one of the 12 META_PERFORMANCE_GOAL_MAP keys.
 */
export function resolvePerformanceGoalKey(rawInput) {
  if (!rawInput) return 'WEBSITE_CONVERSIONS';

  // If already a valid exact key
  if (typeof rawInput === 'string' && META_PERFORMANCE_GOAL_MAP[rawInput]) {
    return rawInput;
  }

  // If object passed (e.g. node.data)
  let text = '';
  if (typeof rawInput === 'object') {
    if (rawInput.performance_goal_key && META_PERFORMANCE_GOAL_MAP[rawInput.performance_goal_key]) {
      return rawInput.performance_goal_key;
    }
    text = [
      rawInput.performance_goal_key,
      rawInput.performance_goal_label,
      rawInput.optimization_goal,
      rawInput.funnelEvent,
      rawInput.pixel_event,
      rawInput.optimizationEvent,
      rawInput.name,
      rawInput.rawPrompt
    ]
      .filter(Boolean)
      .join(' ')
      .toUpperCase();
  } else {
    text = String(rawInput).toUpperCase();
  }

  if (text.includes('VALUE') || text.includes('ROAS')) {
    return 'WEBSITE_CONVERSION_VALUE';
  }
  if (text.includes('LANDING') || (text.includes('VIEW') && !text.includes('VIDEO') && !text.includes('THRUPLAY'))) {
    return 'LANDING_PAGE_VIEWS';
  }
  if (text.includes('CLICK') || text.includes('TRAFFIC')) {
    return 'LINK_CLICKS';
  }
  if (text.includes('INSTALL') || (text.includes('APP') && !text.includes('EVENT'))) {
    return 'APP_INSTALLS';
  }
  if (text.includes('APP') && text.includes('EVENT')) {
    return 'APP_EVENTS';
  }
  if (text.includes('FORM') || (text.includes('LEAD') && !text.includes('WEBSITE') && !text.includes('PIXEL'))) {
    return 'INSTANT_FORM_LEADS';
  }
  if (text.includes('LEAD') && (text.includes('WEBSITE') || text.includes('PIXEL'))) {
    return 'WEBSITE_LEADS';
  }
  if (text.includes('MESSAGE') || text.includes('CONVERSATION') || text.includes('WHATSAPP')) {
    return 'MESSAGING_CONVERSATIONS';
  }
  if (text.includes('THRUPLAY') || text.includes('VIDEO')) {
    return 'THRUPLAY_VIDEO_VIEWS';
  }
  if (text.includes('REACH')) {
    return 'REACH';
  }
  if (text.includes('IMPRESSION')) {
    return 'IMPRESSIONS';
  }

  return 'WEBSITE_CONVERSIONS';
}

/**
 * Meta Ads Attribution Setting Options & Specification Mapping Table
 */
export const META_ATTRIBUTION_OPTIONS = [
  {
    key: '7d_click_1d_view',
    label: '7-day click or 1-day view (Default)',
    badge: '⏱️ 7d+1dv',
    spec: [
      { event_type: 'CLICK_THROUGH', window_days: 7 },
      { event_type: 'VIEW_THROUGH', window_days: 1 },
    ],
  },
  {
    key: '7d_click_1d_view_1d_ev',
    label: '7-day click, 1-day view or 1-day engagement (New)',
    badge: '⏱️ 7d+1dv+1de',
    spec: [
      { event_type: 'CLICK_THROUGH', window_days: 7 },
      { event_type: 'VIEW_THROUGH', window_days: 1 },
      { event_type: 'ENGAGED_VIDEO_VIEW', window_days: 1 },
    ],
  },
  {
    key: '7d_click',
    label: '7-day click',
    badge: '⏱️ 7d',
    spec: [
      { event_type: 'CLICK_THROUGH', window_days: 7 },
    ],
  },
  {
    key: '1d_click',
    label: '1-day click',
    badge: '⏱️ 1d',
    spec: [
      { event_type: 'CLICK_THROUGH', window_days: 1 },
    ],
  },
  {
    key: '1d_click_1d_view',
    label: '1-day click or 1-day view',
    badge: '⏱️ 1d+1dv',
    spec: [
      { event_type: 'CLICK_THROUGH', window_days: 1 },
      { event_type: 'VIEW_THROUGH', window_days: 1 },
    ],
  },
];

export const META_ATTRIBUTION_SPEC_MAP = {
  '7d_click_1d_view': {
    key: '7d_click_1d_view',
    label: '7-day click or 1-day view (Default)',
    badge: '⏱️ 7d+1dv',
    spec: [
      { event_type: 'CLICK_THROUGH', window_days: 7 },
      { event_type: 'VIEW_THROUGH', window_days: 1 },
    ],
  },
  '7d_click_1d_view_1d_ev': {
    key: '7d_click_1d_view_1d_ev',
    label: '7-day click, 1-day view or 1-day engagement (New)',
    badge: '⏱️ 7d+1dv+1de',
    spec: [
      { event_type: 'CLICK_THROUGH', window_days: 7 },
      { event_type: 'VIEW_THROUGH', window_days: 1 },
      { event_type: 'ENGAGED_VIDEO_VIEW', window_days: 1 },
    ],
  },
  '7d_click': {
    key: '7d_click',
    label: '7-day click',
    badge: '⏱️ 7d',
    spec: [
      { event_type: 'CLICK_THROUGH', window_days: 7 },
    ],
  },
  '1d_click': {
    key: '1d_click',
    label: '1-day click',
    badge: '⏱️ 1d',
    spec: [
      { event_type: 'CLICK_THROUGH', window_days: 1 },
    ],
  },
  '1d_click_1d_view': {
    key: '1d_click_1d_view',
    label: '1-day click or 1-day view',
    badge: '⏱️ 1d+1dv',
    spec: [
      { event_type: 'CLICK_THROUGH', window_days: 1 },
      { event_type: 'VIEW_THROUGH', window_days: 1 },
    ],
  },
};

export const DEFAULT_ATTRIBUTION_SETTING = '7d_click_1d_view';

/**
 * Resolves attribution setting key from raw input, node data, or string.
 * Defaults strictly to '7d_click_1d_view'.
 */
export function resolveAttributionKey(rawInput) {
  if (!rawInput) return DEFAULT_ATTRIBUTION_SETTING;
  if (typeof rawInput === 'object') {
    if (rawInput.attributionSetting && META_ATTRIBUTION_SPEC_MAP[rawInput.attributionSetting]) {
      return rawInput.attributionSetting;
    }
    if (rawInput.attribution_setting && META_ATTRIBUTION_SPEC_MAP[rawInput.attribution_setting]) {
      return rawInput.attribution_setting;
    }
    if (rawInput.key && META_ATTRIBUTION_SPEC_MAP[rawInput.key]) {
      return rawInput.key;
    }
  }
  const str = String(rawInput).trim();
  if (META_ATTRIBUTION_SPEC_MAP[str]) {
    return str;
  }
  const lower = str.toLowerCase();
  if (
    lower.includes('7d_click_1d_view_1d_ev') ||
    (lower.includes('7') && lower.includes('view') && (lower.includes('ev') || lower.includes('engage') || lower.includes('video')))
  ) {
    return '7d_click_1d_view_1d_ev';
  }
  if (lower.includes('7d_click_1d_view') || (lower.includes('7') && lower.includes('view'))) {
    return '7d_click_1d_view';
  }
  if (lower.includes('1d_click_1d_view') || (lower.includes('1') && lower.includes('view'))) {
    return '1d_click_1d_view';
  }
  if (lower.includes('7d_click') || (lower.includes('7') && lower.includes('click'))) {
    return '7d_click';
  }
  if (lower.includes('1d_click') || (lower.includes('1') && lower.includes('click'))) {
    return '1d_click';
  }
  return DEFAULT_ATTRIBUTION_SETTING;
}

/**
 * Resolves deterministic Meta Graph API attribution_spec JSON array.
 * If a valid array is passed, it validates and returns it verbatim.
 */
export function resolveAttributionSpec(rawInput) {
  if (Array.isArray(rawInput) && rawInput.length > 0) {
    const isValid = rawInput.every(
      (item) => item && typeof item === 'object' && item.event_type && item.window_days
    );
    if (isValid) {
      return rawInput.map((item) => ({
        event_type: String(item.event_type).toUpperCase(),
        window_days: Number(item.window_days),
      }));
    }
  }
  const key = resolveAttributionKey(rawInput);
  return (
    META_ATTRIBUTION_SPEC_MAP[key]?.spec ||
    META_ATTRIBUTION_SPEC_MAP[DEFAULT_ATTRIBUTION_SETTING].spec
  );
}

/**
 * Resolves compact badge label for canvas node card display.
 * e.g., '⏱️ 7d+1dv', '⏱️ 7d+1dv+1de'
 */
export function resolveAttributionBadge(rawInput) {
  const key = resolveAttributionKey(rawInput);
  return META_ATTRIBUTION_SPEC_MAP[key]?.badge || '⏱️ 7d+1dv';
}
