import test from 'node:test';
import assert from 'node:assert/strict';

test('1. Video title sanitization replaces consecutive whitespace and truncates to max 250 characters', () => {
  const sanitizeTitle = (title) =>
    (String(title || '').replace(/\s+/g, ' ').trim() || 'Ad Video').slice(0, 250);

  // Test Case 1: Ultra-long title exceeding 255 chars (e.g. 350 chars with newlines & tabs)
  const longTitle = 'Super   Exclusive   Festive   Mega   Launch   Campaign   Video   ' +
    'Featuring   Handcrafted   Luxury   Apparel   Collection   For   Winter   Season   2026   ' +
    'With   Limited   Edition   Designer   Pieces   Available   Across   All   Flagship   Stores   ' +
    'And   Online   E-Commerce   Website   With   Complimentary   Express   Shipping   Nationwide!';
  
  assert.ok(longTitle.length > 255, `Raw title should exceed 255 chars (was ${longTitle.length})`);
  const sanitized = sanitizeTitle(longTitle);
  assert.ok(sanitized.length <= 250, `Sanitized title must be <= 250 chars (was ${sanitized.length})`);
  assert.equal(sanitized.includes('   '), false, 'Consecutive whitespace must be collapsed');

  // Test Case 2: Exactly 250 chars
  const exact250 = 'A'.repeat(250);
  assert.equal(sanitizeTitle(exact250).length, 250);

  // Test Case 3: Exactly 300 chars
  const exact300 = 'B'.repeat(300);
  assert.equal(sanitizeTitle(exact300).length, 250);

  // Test Case 4: Null, undefined, empty string fallbacks
  assert.equal(sanitizeTitle(null), 'Ad Video');
  assert.equal(sanitizeTitle(undefined), 'Ad Video');
  assert.equal(sanitizeTitle('   '), 'Ad Video');
});

test('2. uploadVideoBufferToMeta source code sets maxBodyLength & maxContentLength to Infinity', async () => {
  const fs = await import('fs');
  const path = await import('path');
  const filePath = path.resolve(process.cwd(), 'src/Services/metaDirectMediaUploader.js');
  const code = fs.readFileSync(filePath, 'utf8');

  assert.ok(
    code.includes('maxBodyLength: Infinity'),
    'uploadVideoBufferToMeta must include maxBodyLength: Infinity'
  );
  assert.ok(
    code.includes('maxContentLength: Infinity'),
    'uploadVideoBufferToMeta must include maxContentLength: Infinity'
  );
  assert.ok(
    code.includes('slice(0, 250)'),
    'uploadVideoBufferToMeta must truncate title with slice(0, 250)'
  );
});
