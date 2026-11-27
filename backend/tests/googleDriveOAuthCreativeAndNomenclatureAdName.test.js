import test from 'node:test';
import assert from 'node:assert/strict';
import { extractDriveFileId } from '../src/Services/googleDriveMediaService.js';
import { cleanAdAccountId } from '../src/Services/metaDirectMediaUploader.js';
import { resolveAnthropicModel } from '../src/utils/anthropicModel.js';
import {
  executeRowByRowSheetUpload,
  executeUploadSheetRowAd,
} from '../src/Services/canvasToolExecutor.js';

test('1. extractDriveFileId extracts exact file ID from all Google Drive URL formats and smart chips', () => {
  const fileId = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms';

  const urls = [
    `https://drive.google.com/file/d/${fileId}/view?usp=sharing`,
    `https://drive.google.com/open?id=${fileId}`,
    `https://drive.google.com/uc?id=${fileId}&export=download`,
    `https://lh3.googleusercontent.com/d=${fileId}`,
    `https://drive.google.com/file/d/${fileId}`,
    fileId,
  ];

  for (const url of urls) {
    const extracted = extractDriveFileId(url);
    assert.equal(extracted, fileId, `Failed to extract from ${url}`);
  }
});

test('2. cleanAdAccountId strips "act_" prefix cleanly', () => {
  assert.equal(cleanAdAccountId('act_1416124059911929'), '1416124059911929');
  assert.equal(cleanAdAccountId('1416124059911929'), '1416124059911929');
  assert.equal(cleanAdAccountId(' act_987654321 '), '987654321');
});

test('3. executeRowByRowSheetUpload strictly extracts Ad Name from "Nomenclature" column for Rows 2, 3, 4, 5', async () => {
  const mockGraph = {
    nodes: [
      {
        id: 'node_channel_1',
        type: 'ad_channel',
        data: {
          channel_type: 'meta_ads',
          ad_account_id: 'act_1416124059911929',
          account_name: 'Impetus Ad Account',
          performance_goal_key: 'WEBSITE_CONVERSION_VALUE',
          destination_type: 'WEBSITE',
          custom_event_type: 'PURCHASE',
          page_id: '100089765432100',
        },
      },
      {
        id: 'node_warehouse_1',
        type: 'data_warehouse',
        data: {
          sheets: [
            {
              sheetName: 'Utsav Ads',
              tabs: [
                {
                  tabName: 'Tithi Mix',
                  isActive: true,
                  start_row: 2,
                  end_row: 5,
                  ad_name_column: 'Nomenclature',
                  rows: [
                    {
                      _sheetRowNumber: 2,
                      Nomenclature: 'Utsav_Diwali_Row2_Video_Adv',
                      'Creative Smart Chips': 'https://drive.google.com/file/d/1A2B3C4D5E6F7G8H9I0J1K2L3M4N/view',
                      Headline: 'Celebrate Diwali With Divine Blessings',
                      Primary_Text: 'Book special puja online.',
                    },
                    {
                      _sheetRowNumber: 3,
                      Nomenclature: 'Utsav_Govardhan_Row3_Image_Offer',
                      'Creative Smart Chips': 'https://drive.google.com/file/d/1O2P3Q4R5S6T7U8V9W0X1Y2Z3A4B/view',
                      Headline: 'Govardhan Puja Special Offer',
                      Primary_Text: 'Flat 20% off on festive kits.',
                    },
                    {
                      _sheetRowNumber: 4,
                      Nomenclature: 'Utsav_BhaiDooj_Row4_Image_Gift',
                      'Creative Smart Chips': 'https://drive.google.com/file/d/1C2D3E4F5G6H7I8J9K0L1M2N3O4P/view',
                      Headline: 'Bhai Dooj Gift Hampers',
                      Primary_Text: 'Express delivery across India.',
                    },
                    {
                      _sheetRowNumber: 5,
                      Nomenclature: 'Utsav_Chhath_Row5_Image_Prasad',
                      'Creative Smart Chips': 'https://drive.google.com/file/d/1Q2R3S4T5U6V7W8X9Y0Z1A2B3C4D/view',
                      Headline: 'Pure Chhath Prasad Kits',
                      Primary_Text: 'Order holy prasad delivered home.',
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

  const result = await executeRowByRowSheetUpload({
    workspaceId: 'test_ws',
    canvasGraph: mockGraph,
    input: {
      worksheetTitle: 'Tithi Mix',
      startRow: 2,
      endRow: 5,
      adNameColumn: 'Nomenclature',
      campaignId: 'camp_existing_123',
      adSetId: 'adset_existing_456',
    },
  });

  assert.equal(result.success, true);
  assert.equal(result.campaignId, 'camp_existing_123', 'Reused existing campaignId');
  assert.equal(result.adSetId, 'adset_existing_456', 'Reused existing adSetId');
  assert.equal(result.totalUploaded, 4);

  // Validate strict Nomenclature mapping
  assert.equal(result.results[0].sheetRowNumber, 2);
  assert.equal(result.results[0].adName, 'Utsav_Diwali_Row2_Video_Adv');

  assert.equal(result.results[1].sheetRowNumber, 3);
  assert.equal(result.results[1].adName, 'Utsav_Govardhan_Row3_Image_Offer');

  assert.equal(result.results[2].sheetRowNumber, 4);
  assert.equal(result.results[2].adName, 'Utsav_BhaiDooj_Row4_Image_Gift');

  assert.equal(result.results[3].sheetRowNumber, 5);
  assert.equal(result.results[3].adName, 'Utsav_Chhath_Row5_Image_Prasad');
});

test('4. executeUploadSheetRowAd supports single row upload into existing adset', async () => {
  const mockGraph = {
    nodes: [
      {
        id: 'node_channel_1',
        type: 'ad_channel',
        data: {
          channel_type: 'meta_ads',
          ad_account_id: 'act_1416124059911929',
        },
      },
      {
        id: 'node_warehouse_1',
        type: 'data_warehouse',
        data: {
          sheets: [
            {
              sheetName: 'Utsav Ads',
              tabs: [
                {
                  tabName: 'Tithi Mix',
                  isActive: true,
                  rows: [
                    {
                      _sheetRowNumber: 2,
                      Nomenclature: 'Utsav_Diwali_Row2_Video_Adv',
                      'Creative Smart Chips': 'https://drive.google.com/file/d/1A2B3C4D5E6F7G8H9I0J1K2L3M4N/view',
                    },
                    {
                      _sheetRowNumber: 3,
                      Nomenclature: 'Utsav_Govardhan_Row3_Image_Offer',
                      'Creative Smart Chips': 'https://drive.google.com/file/d/1O2P3Q4R5S6T7U8V9W0X1Y2Z3A4B/view',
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

  const result = await executeUploadSheetRowAd({
    workspaceId: 'test_ws',
    canvasGraph: mockGraph,
    input: {
      worksheetTitle: 'Tithi Mix',
      rowNumber: 2,
      campaignId: 'camp_existing_123',
      adSetId: 'adset_existing_456',
    },
  });

  assert.equal(result.success, true);
  assert.equal(result.totalUploaded, 1);
  assert.equal(result.results[0].sheetRowNumber, 2);
  assert.equal(result.results[0].adName, 'Utsav_Diwali_Row2_Video_Adv');
});

test('5. resolveAnthropicModel normalizes legacy and short model names into valid Anthropic API IDs', () => {
  assert.equal(resolveAnthropicModel('claude-sonnet-5-5'), 'claude-sonnet-5-5');
  assert.equal(resolveAnthropicModel('claude-3-5-sonnet'), 'claude-sonnet-5-5');
  assert.equal(resolveAnthropicModel('claude-3.5-sonnet'), 'claude-sonnet-5-5');
  assert.equal(resolveAnthropicModel('claude-sonnet-4-5'), 'claude-sonnet-5-5');
  assert.equal(resolveAnthropicModel('sonnet'), 'claude-sonnet-5-5');
  assert.equal(resolveAnthropicModel('claude-opus-5-5'), 'claude-opus-5-5');
  assert.equal(resolveAnthropicModel('claude-haiku-5-5'), 'claude-haiku-5-5');
  assert.equal(resolveAnthropicModel('claude-fable-5-2'), 'claude-fable-5-2');
  assert.equal(resolveAnthropicModel('claude-sonnet-4-6'), 'claude-sonnet-4-6');
  assert.equal(resolveAnthropicModel('claude-3-5-haiku'), 'claude-haiku-5-5');
  assert.equal(resolveAnthropicModel(undefined), 'claude-sonnet-5-5');
  assert.equal(resolveAnthropicModel(''), 'claude-sonnet-5-5');
});
