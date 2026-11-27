import test from 'node:test';
import assert from 'node:assert/strict';
import {
  executeGetWorksheetData,
  executeListWorksheets,
  executeGetAdChannelContext,
  executeRowByRowSheetUpload,
} from '../src/Services/canvasToolExecutor.js';

test('1. executeGetWorksheetData accurately retrieves rows and formatted Markdown table for "Tithi Mix"', async () => {
  const mockCanvasGraph = {
    nodes: [
      {
        id: 'dw_test',
        type: 'data_warehouse',
        data: {
          title: 'Storage: Tithi Mix Pipeline',
          sheets: [
            {
              sheetName: 'Tithi Mix Sheet',
              sheetUrl: 'https://docs.google.com/spreadsheets/d/1Xyz998877/edit',
              tabs: [
                {
                  tabName: 'Tithi Mix',
                  title: 'Tithi Mix',
                  selected: true,
                  isActive: true,
                  start_row: 2,
                  end_row: 10,
                  ad_name_column: 'Ad_Nomenclature',
                  columns: ['Ad_Nomenclature', 'Headline', 'Primary_Text', 'Creative_URL', 'CTA'],
                  rows: [
                    {
                      _sheetRowNumber: 2,
                      Ad_Nomenclature: 'TM_Festive_01',
                      Headline: 'Diwali Special Offer',
                      Primary_Text: 'Flat 30% discount on festive kits',
                      Creative_URL: 'https://images.example.com/festive1.jpg',
                      CTA: 'Shop Now',
                    },
                    {
                      _sheetRowNumber: 3,
                      Ad_Nomenclature: 'TM_Festive_02',
                      Headline: 'Glow Up This Season',
                      Primary_Text: 'Natural radiance elixir',
                      Creative_URL: 'https://images.example.com/festive2.jpg',
                      CTA: 'Order Today',
                    },
                    {
                      _sheetRowNumber: 4,
                      Ad_Nomenclature: 'TM_Festive_03',
                      Headline: 'Limited Edition Glow',
                      Primary_Text: 'Free roller on orders above 1999',
                      Creative_URL: 'https://images.example.com/festive3.jpg',
                      CTA: 'Claim Offer',
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    ],
  };

  const res = await executeGetWorksheetData({
    workspaceId: 'default',
    canvasGraph: mockCanvasGraph,
    input: { worksheetTitle: 'Tithi Mix' },
  });

  assert.equal(res.success, true);
  assert.equal(res.tabTitle, 'Tithi Mix');
  assert.equal(res.returnedRowCount, 3);
  assert.equal(res.adNameColumn, 'Ad_Nomenclature');
  assert.ok(res.markdownTable.includes('TM_Festive_01'));
  assert.ok(res.markdownTable.includes('TM_Festive_02'));
  assert.ok(res.markdownTable.includes('TM_Festive_03'));
  assert.equal(res.rows[0].Ad_Nomenclature, 'TM_Festive_01');
});

test('2. executeListWorksheets lists all connected tabs and column headers', async () => {
  const mockCanvasGraph = {
    nodes: [
      {
        id: 'dw_test',
        type: 'data_warehouse',
        data: {
          sheets: [
            {
              sheetName: 'Catalog 2026',
              tabs: [
                {
                  tabName: 'Tithi Mix',
                  selected: true,
                  isActive: true,
                  columns: ['SKU', 'Ad_Name', 'Price'],
                  rows: [{ _sheetRowNumber: 2, SKU: 'A1', Ad_Name: 'Item 1' }],
                },
                {
                  tabName: 'Inactive Tab',
                  selected: false,
                  isActive: false,
                  columns: ['Old_ID'],
                  rows: [],
                },
              ],
            },
          ],
        },
      },
    ],
  };

  const res = await executeListWorksheets({
    workspaceId: 'default',
    canvasGraph: mockCanvasGraph,
  });

  assert.equal(res.success, true);
  assert.equal(res.totalWorksheets, 2);
  const tithiTab = res.worksheets.find((w) => w.tabTitle === 'Tithi Mix');
  assert.ok(tithiTab);
  assert.equal(tithiTab.isActive, true);
  assert.deepEqual(tithiTab.columns, ['SKU', 'Ad_Name', 'Price']);
});

test('3. executeGetAdChannelContext retrieves locked Meta account and ODAX parameters', async () => {
  const mockCanvasGraph = {
    nodes: [
      {
        id: 'ac_test',
        type: 'ad_channel',
        data: {
          ad_account_id: '1161306233741303',
          accountName: 'Meta Ads: UA Ad Account',
          performance_goal_key: 'WEBSITE_CONVERSIONS',
          optimization_goal: 'OFFSITE_CONVERSIONS',
          campaign_objective: 'OUTCOME_SALES',
          conversion_location: 'WEBSITE',
          custom_event_type: 'PURCHASE',
          pixel_id: 'pixel_998877',
          funnels: [
            {
              name: 'Festive Flash Sale',
              classifiedStage: 'BoFU',
              optimizationEvent: 'Purchase',
              budgetPercent: 50,
            },
          ],
        },
      },
    ],
  };

  const res = await executeGetAdChannelContext({
    workspaceId: 'default',
    canvasGraph: mockCanvasGraph,
  });

  assert.equal(res.success, true);
  assert.equal(res.channelsCount, 1);
  assert.equal(res.primaryChannel.lockedAccountId, 'act_1161306233741303');
  assert.equal(res.primaryChannel.performanceGoalKey, 'WEBSITE_CONVERSIONS');
  assert.equal(res.primaryChannel.campaignObjective, 'OUTCOME_SALES');
  assert.equal(res.primaryChannel.optimizationGoal, 'OFFSITE_CONVERSIONS');
  assert.equal(res.primaryChannel.conversionLocation, 'WEBSITE');
  assert.equal(res.primaryChannel.customEventType, 'PURCHASE');
  assert.equal(res.primaryChannel.funnelsCount, 1);
});

test('4. executeRowByRowSheetUpload resolves "Creative Smart Chips" and outputs complete Campaign -> AdSet -> Ads hierarchy', async () => {
  const mockCanvasGraph = {
    nodes: [
      {
        id: 'ac_test',
        type: 'ad_channel',
        data: {
          ad_account_id: '1416124059911929',
          accountName: 'Meta Ads: Scale Account',
          performance_goal_key: 'WEBSITE_CONVERSION_VALUE',
        },
      },
      {
        id: 'dw_test',
        type: 'data_warehouse',
        data: {
          sheets: [
            {
              sheetName: 'Utsav Ads',
              tabs: [
                {
                  tabName: 'Tithi Mix',
                  selected: true,
                  isActive: true,
                  start_row: 2,
                  end_row: 4,
                  ad_name_column: 'Ad_Name',
                  columns: ['Ad_Name', 'Headline', 'Primary_Text', 'Creative Smart Chips'],
                  rows: [
                    {
                      _sheetRowNumber: 2,
                      Ad_Name: 'Tithi_Mix_01_Video',
                      Headline: 'Utsav Festive Special',
                      Primary_Text: 'Limited edition festive box',
                      'Creative Smart Chips': 'https://drive.google.com/file/d/1Babc1234567890xyzQWERTYUIOP/view',
                    },
                    {
                      _sheetRowNumber: 3,
                      Ad_Name: 'Tithi_Mix_02_Video',
                      Headline: 'Glow Up Now',
                      Primary_Text: 'Natural ingredients',
                      'Creative Smart Chips': 'https://drive.google.com/file/d/1Cdef0987654321xyzPOIUYTREWQ/view',
                    },
                    {
                      _sheetRowNumber: 4,
                      Ad_Name: 'Tithi_Mix_03_Video',
                      Headline: 'Chhath Puja Edition',
                      Primary_Text: 'Pure wellness gift',
                      'Creative Smart Chips': 'https://drive.google.com/file/d/1Dghi1122334455xyzLKJHGFDSAQ/view',
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    ],
  };

  const res = await executeRowByRowSheetUpload({
    workspaceId: 'default',
    canvasGraph: mockCanvasGraph,
    input: {
      worksheetTitle: 'Tithi Mix',
      campaignName: 'frist love',
      adSetName: 'last love',
    },
  });

  assert.equal(res.success, true);
  assert.equal(res.lockedAccountId, 'act_1416124059911929');
  assert.equal(res.totalUploaded, 3);
  assert.equal(res.results.length, 3);
  assert.equal(res.results[0].adName, 'Tithi_Mix_01_Video');
  assert.ok(res.results[0].mediaUrl.includes('1Babc1234567890xyzQWERTYUIOP'));
  assert.ok(res.summaryMarkdown.includes('Tithi_Mix_01_Video'));
  assert.ok(res.summaryMarkdown.includes('frist love'));
  assert.ok(res.summaryMarkdown.includes('last love'));
});
