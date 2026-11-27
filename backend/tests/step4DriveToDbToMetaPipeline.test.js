import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { SheetRowCreative } from '../src/Models/SheetRowCreative.js';
import {
  normalizeRawAccountId,
  uploadVideoToMetaAdvideos,
  prepareRowCreativeForMeta,
  getRowCreativeMapping,
  updateRowCreativeAdCreated,
  updateRowCreativeFailed,
} from '../src/Services/rowCreativeService.js';

test('1. Normalize accountId consistently everywhere', () => {
  assert.equal(normalizeRawAccountId('act_1416124059911929'), '1416124059911929');
  assert.equal(normalizeRawAccountId('1416124059911929'), '1416124059911929');
  assert.equal(normalizeRawAccountId('ACT_9988776655'), '9988776655');
  assert.equal(normalizeRawAccountId('  act_123456  '), '123456');

  // Verify Mongoose schema setter normalizes accountId
  const creativeDoc = new SheetRowCreative({
    accountId: 'act_5544332211',
    spreadsheetId: 'sheet_sample',
    sheetName: 'Tab1',
    rowNumber: 2,
    sourceCreativeUrl: 'https://example.com/video.mp4',
    mediaType: 'video',
  });
  assert.equal(creativeDoc.accountId, '5544332211', 'Schema setter must strip act_ prefix');
  assert.ok(SheetRowCreative.schema.path('status').enumValues.includes('uploaded'), 'Status enum must include "uploaded"');
});

test('2. uploadVideoToMetaAdvideos source code verifies form-data stream, title truncation & 5-min timeout', async () => {
  const filePath = path.resolve(process.cwd(), 'src/Services/rowCreativeService.js');
  const code = fs.readFileSync(filePath, 'utf8');

  assert.ok(code.includes('https://graph-video.facebook.com/v21.0/${metaAccountId}/advideos'), 'Must target graph-video.facebook.com /advideos');
  assert.ok(code.includes('fs.createReadStream(localFilePath)'), 'Must stream video using fs.createReadStream');
  assert.ok(code.includes('maxBodyLength: Infinity'), 'Must specify maxBodyLength: Infinity for large videos');
  assert.ok(code.includes('maxContentLength: Infinity'), 'Must specify maxContentLength: Infinity');
  assert.ok(code.includes('timeout: 300000'), 'Must specify timeout: 300000 (5 minutes)');
  assert.ok(code.includes('.slice(0, 250)'), 'Must strictly truncate title to 250 characters');
});

test('3. Resume guarantee: downloaded row on disk with null metaVideoId skips Drive re-download', async () => {
  const accountId = 'act_888777666';
  const spreadsheetId = 'sheet_resume_test';
  const sheetName = 'ResumeTab';
  const rowNumber = 4;
  const rawUrl = 'https://example.com/creatives/large_93mb_video.mp4';
  const adName = 'Resume_Flow_Video_Ad';

  // Step 3a: First preparation (simulating initial download phase)
  const initial = await prepareRowCreativeForMeta({
    userId: 'user_resume_1',
    accountId,
    spreadsheetId,
    sheetName,
    rowNumber,
    adName,
    creativeUrl: rawUrl,
    // No metaAccessToken passed -> leaves status: "downloaded" and metaVideoId: null
  });

  assert.ok(initial, 'Initial doc created');
  assert.equal(initial.status, 'downloaded');
  assert.equal(initial.metaVideoId, null);
  assert.ok(initial.localFilePath, 'Local file path saved on disk');
  assert.ok(fs.existsSync(initial.localFilePath), 'Video file must exist on disk');

  // Verify mapping
  const docFromDb = await getRowCreativeMapping({ accountId, spreadsheetId, sheetName, rowNumber });
  assert.equal(docFromDb.status, 'downloaded');
  assert.equal(docFromDb.metaVideoId, null);

  // Step 3b: Second call with resume from disk
  let stepMessages = [];
  const resumed = await prepareRowCreativeForMeta({
    userId: 'user_resume_1',
    accountId,
    spreadsheetId,
    sheetName,
    rowNumber,
    adName,
    creativeUrl: rawUrl,
    onProgress: (msg) => stepMessages.push(msg),
  });

  assert.equal(resumed.localFilePath, initial.localFilePath, 'Local file path must remain identical');
  assert.ok(
    stepMessages.some((m) => m.includes('skipping Google Drive re-download') || m.includes('Found local file')),
    'Progress message must confirm Drive re-download was skipped'
  );
});

test('4. DB write-back guarantee: updates on doc._id for upload success, ad creation & failure', async () => {
  const accountId = 'act_1122334455';
  const spreadsheetId = 'sheet_writeback_test';
  const sheetName = 'WriteBackTab';
  const rowNumber = 5;

  const doc = await prepareRowCreativeForMeta({
    userId: 'user_wb_1',
    accountId,
    spreadsheetId,
    sheetName,
    rowNumber,
    adName: 'WriteBack_Ad_Row_5',
    creativeUrl: 'https://example.com/asset_row5.mp4',
  });

  // Test failure write-back
  await updateRowCreativeFailed({
    _id: doc._id,
    accountId,
    spreadsheetId,
    sheetName,
    rowNumber,
    errorMessage: 'Meta API rate limit reached (#17)',
  });

  let mapping = await getRowCreativeMapping({ accountId, spreadsheetId, sheetName, rowNumber });
  assert.equal(mapping.status, 'failed');
  assert.equal(mapping.errorMessage, 'Meta API rate limit reached (#17)');

  // Test Ad and Creative ID write-back on doc._id
  await updateRowCreativeAdCreated({
    _id: doc._id,
    accountId: '1122334455', // Test with raw accountId (no act_ prefix)
    spreadsheetId,
    sheetName,
    rowNumber,
    metaCreativeId: 'meta_creative_998877',
    metaAdId: 'meta_ad_554433',
  });

  mapping = await getRowCreativeMapping({ accountId: 'act_1122334455', spreadsheetId, sheetName, rowNumber });
  assert.equal(mapping.status, 'ad_created');
  assert.equal(mapping.metaCreativeId, 'meta_creative_998877');
  assert.equal(mapping.metaAdId, 'meta_ad_554433');
  assert.equal(mapping.errorMessage, null);
});
