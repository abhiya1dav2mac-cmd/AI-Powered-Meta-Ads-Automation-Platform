import test from 'node:test';
import assert from 'node:assert/strict';

import {
  extractSpreadsheetId,
} from '../src/Services/googleSheetsService.js';

import {
  resolveDataWarehouseSheets,
} from '../src/Services/googleSheetResolver.js';

import {
  buildAgentContextFromGraph,
} from '../src/Services/contextCompiler.js';

test('1. extractSpreadsheetId handles URLs and IDs cleanly', () => {
  const url1 = 'https://docs.google.com/spreadsheets/d/1EJCyj3NqgSOkh_TEST_123/edit#gid=0';
  const url2 = 'https://docs.google.com/spreadsheets/d/1EJCyj3NqgSOkh_TEST_456/edit?usp=sharing';
  const rawId = '1EJCyj3NqgSOkh_TEST_789';

  assert.equal(extractSpreadsheetId(url1), '1EJCyj3NqgSOkh_TEST_123');
  assert.equal(extractSpreadsheetId(url2), '1EJCyj3NqgSOkh_TEST_456');
  assert.equal(extractSpreadsheetId(rawId), '1EJCyj3NqgSOkh_TEST_789');
});

test('2. Ad Channel Strict Lock: account_id, performance_goal_key, and resolved_meta_params', () => {
  const mockCanvasData = {
    nodes: [
      {
        id: 'node_channel_1',
        type: 'ad_channel',
        data: {
          label: 'Meta Ads: Aura Luxe',
          account_id: '1405197426806546',
          ad_account_id: 'act_1405197426806546',
          account_name: 'Aura Luxe Wellness Act',
          performance_goal_key: 'WEBSITE_CONVERSION_VALUE',
          optimization_goal: 'VALUE',
          destination_type: 'WEBSITE',
          campaign_objective: 'OUTCOME_SALES',
          custom_event_type: 'PURCHASE',
          pixel_id: '999888777',
        },
      },
    ],
    edges: [],
  };

  const compiled = buildAgentContextFromGraph(mockCanvasData);

  assert.ok(compiled.activeAiContextLayer);
  assert.equal(compiled.activeAiContextLayer.locked_ad_account_id, 'act_1405197426806546');
  assert.equal(compiled.activeAiContextLayer.performance_goal_key, 'WEBSITE_CONVERSION_VALUE');
  assert.equal(compiled.activeAiContextLayer.optimization_goal, 'VALUE');
  assert.equal(compiled.activeAiContextLayer.campaign_objective, 'OUTCOME_SALES');
  assert.equal(compiled.activeAiContextLayer.destination_type, 'WEBSITE');

  assert.ok(compiled.aiPromptContextBlock.includes('[LOCKED META ADS CHANNEL PARAMETERS — DO NOT OVERRIDE]'));
  assert.ok(compiled.aiPromptContextBlock.includes('act_1405197426806546'));
  assert.ok(compiled.aiPromptContextBlock.includes('WEBSITE_CONVERSION_VALUE'));
});

test('3. Row Slicing & Custom Column Mapping for Ad Name in googleSheetResolver', async () => {
  const mockWarehouseNode = {
    id: 'node_dw_1',
    type: 'data_warehouse',
    data: {
      sheets: [
        {
          sheetName: 'Diwali Campaign Master',
          sheetUrl: 'https://docs.google.com/spreadsheets/d/dummy_sheet_id',
          tabs: [
            {
              name: 'Diwali_Ads',
              tabName: 'Diwali_Ads',
              selected: true,
              isActive: true,
              start_row: 3,
              end_row: 5,
              ad_name_column: 'Final_Nomenclature',
              columns: ['Final_Nomenclature', 'Primary_Text', 'Headline', 'Media_Link'],
              rows: [
                {
                  _sheetRowNumber: 2,
                  Final_Nomenclature: 'Ad_Row_2_Should_Be_Excluded',
                  Primary_Text: 'Text 2',
                  Headline: 'Head 2',
                },
                {
                  _sheetRowNumber: 3,
                  Final_Nomenclature: 'Diwali_PAS_Video_01',
                  Primary_Text: 'Get glowing skin this Diwali',
                  Headline: 'Special Festive Offer',
                },
                {
                  _sheetRowNumber: 4,
                  Final_Nomenclature: 'Diwali_PAS_Video_02',
                  Primary_Text: 'Festive beauty secret',
                  Headline: 'Flat 40% Off',
                },
                {
                  _sheetRowNumber: 5,
                  Final_Nomenclature: 'Diwali_PAS_Video_03',
                  Primary_Text: 'Ultimate Diwali Radiance',
                  Headline: 'Limited Edition Box',
                },
                {
                  _sheetRowNumber: 6,
                  Final_Nomenclature: 'Ad_Row_6_Should_Be_Excluded',
                  Primary_Text: 'Text 6',
                  Headline: 'Head 6',
                },
              ],
            },
            {
              name: 'Excluded_Tab',
              tabName: 'Excluded_Tab',
              selected: false,
              isActive: false,
              rows: [{ Final_Nomenclature: 'Should_Not_Appear' }],
            },
          ],
        },
      ],
    },
  };

  const resolved = await resolveDataWarehouseSheets(mockWarehouseNode);

  assert.equal(resolved.sheets.length, 1);
  const activeTabs = resolved.sheets[0].activeTabs;
  assert.equal(activeTabs.length, 1);
  assert.equal(activeTabs[0].tabName, 'Diwali_Ads');

  // Strict row range filtering: only rows 3, 4, 5
  assert.equal(activeTabs[0].rows.length, 3);
  assert.equal(activeTabs[0].rows[0]._sheetRowNumber, 3);
  assert.equal(activeTabs[0].rows[1]._sheetRowNumber, 4);
  assert.equal(activeTabs[0].rows[2]._sheetRowNumber, 5);

  // Exact Ad Name extracted from user-designated column "Final_Nomenclature"
  assert.equal(activeTabs[0].rows[0].aliases.ad_name, 'Diwali_PAS_Video_01');
  assert.equal(activeTabs[0].rows[1].aliases.ad_name, 'Diwali_PAS_Video_02');
  assert.equal(activeTabs[0].rows[2].aliases.ad_name, 'Diwali_PAS_Video_03');

  // Excluded tab must be in excludedTabs
  assert.equal(resolved.sheets[0].excludedTabs.length, 1);
  assert.equal(resolved.sheets[0].excludedTabs[0].tabName, 'Excluded_Tab');
});

test('4. Context Compiler includes Row-Range and Column-Headers in aiPromptContextBlock', () => {
  const mockGraph = {
    nodes: [
      {
        id: 'bu_1',
        type: 'business_unit',
        data: { unitName: 'Aura Luxe Wellness', currency: 'INR' },
      },
      {
        id: 'ad_1',
        type: 'ad_channel',
        businessUnitId: 'bu_1',
        data: {
          account_id: 'act_1405197426806546',
          account_name: 'Aura Luxe Meta',
          performance_goal_key: 'WEBSITE_CONVERSION_VALUE',
        },
      },
      {
        id: 'dw_1',
        type: 'data_warehouse',
        businessUnitId: 'bu_1',
        data: {
          sheets: [
            {
              sheetName: 'Diwali Campaign Master',
              tabs: [
                {
                  name: 'Diwali_Ads',
                  title: 'Diwali_Ads',
                  selected: true,
                  isActive: true,
                  start_row: 5,
                  end_row: 12,
                  ad_name_column: 'Final_Nomenclature',
                  columns: ['Final_Nomenclature', 'Headline', 'Primary_Text'],
                  rowCount: 20,
                  rows: [],
                },
              ],
            },
          ],
        },
      },
    ],
    edges: [],
  };

  const compiled = buildAgentContextFromGraph(mockGraph);
  const promptBlock = compiled.aiPromptContextBlock;

  assert.ok(promptBlock.includes('Row Range: 5 to 12'));
  assert.ok(promptBlock.includes('Configured Ad Name Column: "Final_Nomenclature"'));
  assert.ok(promptBlock.includes('Final_Nomenclature, Headline, Primary_Text'));
});
