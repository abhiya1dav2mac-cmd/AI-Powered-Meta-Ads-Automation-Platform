import { getWorkflowGraphByBusinessUnitName } from '../Services/canvasStore.js';
import { buildAgentContextFromGraph } from '../Services/contextCompiler.js';
import { executeScopedWorkflow } from '../Services/canvasExecutionEngine.js';
import { executeAgentTurn } from '../Services/claudeAgent.js';

/**
 * POST /api/agent/resolve-context
 * Resolves a Business Unit by name/slug/ID and compiles its complete
 * topological graph context and validation report.
 */
export async function resolveBusinessUnitContext(req, res, next) {
  try {
    const businessUnitName =
      req.body.businessUnitName ||
      req.body.unitName ||
      req.body.name ||
      req.body.businessUnitId ||
      req.query.businessUnitName ||
      req.query.unitName;
    const workspaceId = req.body.workspaceId || req.query.workspaceId || 'default';

    if (!businessUnitName) {
      return res.status(400).json({
        success: false,
        error: 'Missing required field: businessUnitName (or unitName).',
      });
    }

    const graphData = await getWorkflowGraphByBusinessUnitName(businessUnitName, workspaceId);
    const context = buildAgentContextFromGraph(graphData);

    res.json({
      success: true,
      businessUnitId: context.businessUnitId,
      unitName: context.unitName,
      validation: context.validation,
      topologicalOrder: context.topologicalOrder,
      workflowSteps: context.workflowSteps,
      context,
    });
  } catch (err) {
    if (err.statusCode === 404) {
      return res.status(404).json({
        success: false,
        error: err.message,
        availableUnits: err.availableUnits || [],
      });
    }
    next(err);
  }
}

/**
 * POST /api/agent/execute-workflow
 * Executes the downstream actions of a Business Unit workflow in topological order:
 * 1. Resolves graph by businessUnitName or businessUnitId.
 * 2. Compiles categorized context and validates completeness.
 * 3. Synthesizes ad variations & campaign configurations across connected funnels.
 * 4. Optionally triggers Claude AI Agent reasoning if prompt is provided.
 */
export async function executeWorkflow(req, res, next) {
  try {
    const {
      businessUnitName,
      unitName,
      businessUnitId,
      prompt,
      workspaceId = 'default',
      executionPayload = {},
      targetChannels = [],
    } = req.body;

    const targetName = businessUnitName || unitName || businessUnitId;

    if (!targetName && !prompt) {
      return res.status(400).json({
        success: false,
        error: 'Please provide businessUnitName (or prompt containing a Business Unit name).',
      });
    }

    // If only prompt is provided without explicit businessUnitName, run agent turn which auto-calls resolve tool
    if (!targetName && prompt) {
      const agentResult = await executeAgentTurn({
        workspaceId,
        userPrompt: prompt,
      });
      return res.json({
        success: true,
        agentExecution: agentResult,
      });
    }

    // 1. Resolve and compile graph context
    const graphData = await getWorkflowGraphByBusinessUnitName(targetName, workspaceId);
    const context = buildAgentContextFromGraph(graphData);

    // 2. Pre-flight check: If critical nodes are missing, report validation notice
    if (!context.validation.isValid) {
      return res.status(422).json({
        success: false,
        status: 'BLOCKED',
        businessUnit: context.businessUnit,
        validation: context.validation,
        workflowSteps: context.workflowSteps,
        message: `Workflow execution blocked: ${context.validation.warnings.join(' ')}`,
      });
    }

    // 3. Execute topological steps and campaign generation
    const executionResult = await executeScopedWorkflow({
      workspaceId,
      businessUnitId: context.businessUnitId,
      businessUnitName: context.unitName,
      executionPayload: {
        ...executionPayload,
        customPrompt: prompt || executionPayload.customPrompt,
      },
      targetChannels,
    });

    res.json({
      success: true,
      status: executionResult.status,
      businessUnit: context.businessUnit,
      validation: context.validation,
      topologicalOrder: context.topologicalOrder,
      workflowSteps: context.workflowSteps,
      generatedCampaigns: executionResult.generatedCampaigns || [],
      executionResult,
    });
  } catch (err) {
    if (err.statusCode === 404) {
      return res.status(404).json({
        success: false,
        error: err.message,
        availableUnits: err.availableUnits || [],
      });
    }
    next(err);
  }
}
