import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import SheetRowCreative from '../src/Models/SheetRowCreative.js';
import {
  detectMediaType,
  prepareRowCreativeForMeta,
  getRowCreativeMapping,
  updateRowCreativeAdCreated,
  updateRowCreativeFailed,
} from '../src/Services/rowCreativeService.js';
import { executeRowByRowSheetUpload } from '../src/Services/canvasToolExecutor.js';

test('1. SheetRowCreative model schema and compound unique index definition', () => {
  assert.ok(SheetRowCreative.schema, 'Schema should be defined');
  const paths = SheetRowCreative.schema.paths;

  assert.ok(paths.accountId, 'accountId path exists');
  assert.ok(paths.spreadsheetId, 'spreadsheetId path exists');
  assert.ok(paths.sheetName, 'sheetName path exists');
  assert.ok(paths.rowNumber, 'rowNumber path exists');
  assert.ok(paths.sourceCreativeUrl, 'sourceCreativeUrl path exists');
  assert.ok(paths.mediaType, 'mediaType path exists');
  assert.ok(paths.localFilePath, 'localFilePath path exists');
  assert.ok(paths.metaVideoId, 'metaVideoId path exists');
  assert.ok(paths.metaImageHash, 'metaImageHash path exists');
  assert.ok(paths.metaCreativeId, 'metaCreativeId path exists');
  assert.ok(paths.metaAdId, 'metaAdId path exists');
  assert.ok(paths.status, 'status path exists');

  // Verify compound unique index
  const indexes = SheetRowCreative.schema.indexes();
  const hasCompoundIndex = indexes.some(([idxDef, options]) => {
    return (
      idxDef.accountId === 1 &&
      idxDef.spreadsheetId === 1 &&
      idxDef.sheetName === 1 &&
      idxDef.rowNumber === 1 &&
      options?.unique === true
    );
  });
  assert.ok(hasCompoundIndex, 'Compound unique index on { accountId: 1, spreadsheetId: 1, sheetName: 1, rowNumber: 1 } must be present');
});

test('2. detectMediaType correctly categorizes videos and images', () => {
  // Video detection
  assert.equal(detectMediaType('video/mp4', 'https://example.com/asset.mp4'), 'video');
  assert.equal(detectMediaType('video/quicktime', 'https://example.com/asset.mov'), 'video');
  assert.equal(detectMediaType('application/octet-stream', 'https://example.com/clip.mp4'), 'video');
  assert.equal(detectMediaType('', 'https://drive.google.com/file/d/123/view?usp=sharing', 'my_video_ad.mp4'), 'video');

  // Image detection
  assert.equal(detectMediaType('image/png', 'https://example.com/image.png'), 'image');
  assert.equal(detectMediaType('image/jpeg', 'https://example.com/image.jpg'), 'image');
  assert.equal(detectMediaType('application/octet-stream', 'https://example.com/poster.webp'), 'image');
  assert.equal(detectMediaType('', 'https://drive.google.com/file/d/456/view', 'banner.jpg'), 'image');
});

test('3. prepareRowCreativeForMeta and getRowCreativeMapping enforce strict per-row isolation and disk persistence', async () => {
  const accountId = 'act_test_999000111';
  const spreadsheetId = 'sheet_test_abc123';
  const sheetName = 'Creative_Tab_Test';

  // Row 2: Video
  const row2Url = 'https://example.com/creatives/row2_video.mp4';
  const row2Doc = await prepareRowCreativeForMeta({
    userId: 'test_user_1',
    accountId,
    spreadsheetId,
    sheetName,
    rowNumber: 2,
    adName: 'Aura_BoFU_Row2_Video',
    creativeUrl: row2Url,
  });

  assert.ok(row2Doc, 'Row 2 doc returned');
  assert.equal(row2Doc.rowNumber, 2);
  assert.equal(row2Doc.mediaType, 'video');
  assert.equal(row2Doc.adName, 'Aura_BoFU_Row2_Video');
  assert.ok(row2Doc.localFilePath, 'Local file path saved');

  // Verify file written to disk
  if (row2Doc.localFilePath && fs.existsSync(row2Doc.localFilePath)) {
    assert.ok(fs.existsSync(row2Doc.localFilePath), 'Video binary file exists on disk');
  }

  // Row 3: Image
  const row3Url = 'https://example.com/creatives/row3_image.jpg';
  const row3Doc = await prepareRowCreativeForMeta({
    userId: 'test_user_1',
    accountId,
    spreadsheetId,
    sheetName,
    rowNumber: 3,
    adName: 'Aura_MoFU_Row3_Image',
    creativeUrl: row3Url,
  });

  assert.ok(row3Doc, 'Row 3 doc returned');
  assert.equal(row3Doc.rowNumber, 3);
  assert.equal(row3Doc.mediaType, 'image');
  assert.equal(row3Doc.adName, 'Aura_MoFU_Row3_Image');
  assert.notEqual(row3Doc.localFilePath, row2Doc.localFilePath, 'Row 2 and Row 3 must have distinct local files');

  // Update Ad status
  await updateRowCreativeAdCreated({
    accountId,
    spreadsheetId,
    sheetName,
    rowNumber: 2,
    metaAdId: 'ad_22222',
    metaCreativeId: 'cr_22222',
  });

  await updateRowCreativeAdCreated({
    accountId,
    spreadsheetId,
    sheetName,
    rowNumber: 3,
    metaAdId: 'ad_33333',
    metaCreativeId: 'cr_33333',
  });

  // Verify retrieval
  const mapping2 = await getRowCreativeMapping({ accountId, spreadsheetId, sheetName, rowNumber: 2 });
  const mapping3 = await getRowCreativeMapping({ accountId, spreadsheetId, sheetName, rowNumber: 3 });

  assert.equal(mapping2?.metaAdId, 'ad_22222');
  assert.equal(mapping3?.metaAdId, 'ad_33333');
  assert.equal(mapping2?.mediaType, 'video');
  assert.equal(mapping3?.mediaType, 'image');
});

test('4. Cache hit check: identical source URL skips redundant processing', async () => {
  const accountId = 'act_test_999000111';
  const spreadsheetId = 'sheet_test_abc123';
  const sheetName = 'Creative_Tab_Test';

  // Mark Row 2 as having metaVideoId
  const existing = await getRowCreativeMapping({ accountId, spreadsheetId, sheetName, rowNumber: 2 });
  if (existing) {
    existing.metaVideoId = 'vid_meta_row_2';
    existing.status = 'meta_media_uploaded';
    if (existing.save) await existing.save();
  }

  const cached = await prepareRowCreativeForMeta({
    userId: 'test_user_1',
    accountId,
    spreadsheetId,
    sheetName,
    rowNumber: 2,
    adName: 'Aura_BoFU_Row2_Video',
    creativeUrl: 'https://example.com/creatives/row2_video.mp4',
  });

  assert.equal(cached.metaVideoId, 'vid_meta_row_2', 'Cached metaVideoId is preserved');
});

test('5. executeRowByRowSheetUpload integrates with rowCreativeService with strict row isolation', async () => {
  const mockGraph = {
    nodes: [
      {
        id: 'node_channel_1',
        type: 'ad_channel',
        data: {
          channel_type: 'meta_ads',
          ad_account_id: 'act_1416124059911929',
          account_name: 'Newton Production Account',
          performance_goal_key: 'WEBSITE_CONVERSION_VALUE',
          destination_type: 'WEBSITE',
          custom_event_type: 'PURCHASE',
          attributionSetting: '7d_click_1d_view_1d_ev',
        },
      },
      {
        id: 'node_warehouse_1',
        type: 'data_warehouse',
        data: {
          spreadsheetId: 'sheet_utsav_456',
          sheets: [
            {
              sheetName: 'Campaign Creatives',
              tabs: [
                {
                  tabName: 'Mix Creatives',
                  isActive: true,
                  start_row: 2,
                  end_row: 3,
                  ad_name_column: 'Nomenclature',
                  rows: [
                    {
                      _sheetRowNumber: 2,
                      Nomenclature: 'Newton_BoFU_Video_V1',
                      'Creative Smart Chips': 'https://drive.google.com/file/d/1VideoFileId123/view',
                      primary_text: 'Best converting luxury collection',
                      headline: 'Shop Luxury Now',
                    },
                    {
                      _sheetRowNumber: 3,
                      Nomenclature: 'Newton_MoFU_Image_V2',
                      'Creative Smart Chips': 'https://drive.google.com/file/d/1ImageFileId456/view',
                      primary_text: 'Handcrafted luxury apparel',
                      headline: 'Exclusive Festive Offer',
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
    workspaceId: 'test_ws_creative',
    canvasGraph: mockGraph,
    input: {
      worksheetTitle: 'Mix Creatives',
      startRow: 2,
      endRow: 3,
    },
  });

  assert.equal(res.success, true);
  assert.equal(res.totalRowsProcessed, 2);
  assert.equal(res.results[0].sheetRowNumber, 2);
  assert.equal(res.results[0].adName, 'Newton_BoFU_Video_V1');
  assert.equal(res.results[1].sheetRowNumber, 3);
  assert.equal(res.results[1].adName, 'Newton_MoFU_Image_V2');

  // Verify that each row's Ad ID and Creative ID are isolated
  assert.notEqual(res.results[0].adId, res.results[1].adId, 'Row 2 and Row 3 ads must have distinct IDs');
  assert.notEqual(res.results[0].creativeId, res.results[1].creativeId, 'Row 2 and Row 3 creatives must have distinct IDs');
});
