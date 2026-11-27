/**
 * Normalizes user-specified or env Claude model strings into valid Anthropic API model identifiers.
 * E.g.:
 * - "claude-sonnet-5-5" -> "claude-sonnet-5-5"
 * - "claude-3-5-sonnet" -> "claude-sonnet-5-5"
 * - "claude-sonnet-4-5" -> "claude-sonnet-5-5"
 * - "sonnet"            -> "claude-sonnet-5-5"
 * - "claude-opus-5-5"   -> "claude-opus-5-5"
 * - "claude-haiku-5-5"  -> "claude-haiku-5-5"
 * - "claude-fable-5-2"  -> "claude-fable-5-2"
 * - "claude-sonnet-4-6" -> "claude-sonnet-4-6"
 *
 * @param {string} [rawModel]
 * @returns {string}
 */
export const VALID_CURRENT_MODELS = [
  'claude-sonnet-5-5',
  'claude-opus-5-5',
  'claude-haiku-5-5',
  'claude-fable-5-2',
  'claude-sonnet-4-6',
];

export function resolveAnthropicModel(rawModel = process.env.CLAUDE_MODEL) {
  const model = String(rawModel || '').trim().toLowerCase();

  // Pass through valid current model IDs unchanged
  if (VALID_CURRENT_MODELS.includes(model)) {
    return model;
  }

  // Map default, empty, sonnet, legacy claude-3-5-sonnet*, or claude-sonnet-4-5 to claude-sonnet-5-5
  if (
    !model ||
    model === 'sonnet' ||
    model === 'claude-sonnet-4-5' ||
    model === 'claude-3-5-sonnet' ||
    model === 'claude-3.5-sonnet' ||
    model === 'claude-3-5-sonnet-latest' ||
    model.startsWith('claude-3-5-sonnet')
  ) {
    return 'claude-sonnet-5-5';
  }

  if (
    model === 'haiku' ||
    model === 'claude-haiku' ||
    model === 'claude-haiku-4-5' ||
    model === 'claude-3-5-haiku' ||
    model === 'claude-3.5-haiku' ||
    model.startsWith('claude-3-5-haiku')
  ) {
    return 'claude-haiku-5-5';
  }

  if (
    model === 'opus' ||
    model === 'claude-opus' ||
    model === 'claude-3-opus' ||
    model.startsWith('claude-3-opus')
  ) {
    return 'claude-opus-5-5';
  }

  return rawModel;
}

/**
 * Intelligent cost & performance model router:
 * - Routine tool execution, worksheet batch uploads, and ad creations route to ultra-low-cost fast Haiku
 * - Deep creative strategy, multi-account synthesis, and strategic queries route to Sonnet
 *
 * @param {string} prompt
 * @param {string} [rawModel]
 * @returns {string}
 */
export function routeModelForIntent(prompt = '', rawModel = process.env.CLAUDE_MODEL) {
  const p = String(prompt || '').toLowerCase();

  const isComplexStrategy =
    p.includes('strategy') ||
    p.includes('deep dive') ||
    p.includes('audit') ||
    p.includes('compare') ||
    p.includes('why') ||
    p.includes('recommend') ||
    p.includes('portfolio') ||
    p.includes('creative analysis');

  if (isComplexStrategy) {
    return resolveAnthropicModel(rawModel || 'claude-sonnet-5-5');
  }

  // Routine execution, worksheet upload, tool commands -> fast, ultra-low-cost haiku
  const isToolOrUpload =
    p.includes('upload') ||
    p.includes('sheet') ||
    p.includes('row') ||
    p.includes('adset') ||
    p.includes('campaign') ||
    p.includes('create ad') ||
    p.includes('run') ||
    p.includes('start') ||
    p.includes('execute') ||
    p.includes('list worksheets') ||
    p.includes('get data');

  if (isToolOrUpload) {
    return resolveAnthropicModel('claude-haiku-5-5');
  }

  return resolveAnthropicModel(rawModel || 'claude-sonnet-5-5');
}
