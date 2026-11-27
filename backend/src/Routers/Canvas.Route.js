import { Router } from 'express';
import multer from 'multer';
import {
  getCanvas,
  saveCanvas,
  classifyIntent,
  matchWorksheet,
  generateVariations,
  deployToMeta,
  parseSpreadsheet,
  getWorksheetsMetadata,
  verifySpreadsheetLinks,
  autoFillMarketingBrief,
  verifyMediaUrl,
  scrapeAndAutoFillProduct,
} from '../Controllers/Canvas.js';
import {
  resolveBusinessUnitContext,
  executeWorkflow,
} from '../Controllers/Agent.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 }, // 30MB max
});

const router = Router();

router.get('/', getCanvas);
router.post('/', saveCanvas);
router.post('/classify-intent', classifyIntent);
router.post('/match-worksheet', matchWorksheet);
router.post('/generate-variations', generateVariations);
router.post('/deploy', deployToMeta);

// Business-Unit Scoped Workflow Execution & Context Resolution
router.post('/resolve-context', resolveBusinessUnitContext);
router.get('/resolve-context', resolveBusinessUnitContext);
router.post('/execute-workflow', executeWorkflow);

// 100% Real Sheet Parsing, Product Scraping, AI Auto-Fill, and Drive Media Check
router.post('/parse-sheet', upload.single('file'), parseSpreadsheet);
router.post('/parse-google-sheet', parseSpreadsheet);
router.post('/data-warehouse/parse-google-sheet', parseSpreadsheet);
router.post('/data-warehouse/parse-sheets', parseSpreadsheet);
router.get('/sheets/:spreadsheetId/worksheets', getWorksheetsMetadata);
router.get('/data-warehouse/sheets/:spreadsheetId/worksheets', getWorksheetsMetadata);
router.post('/verify-links', verifySpreadsheetLinks);
router.post('/auto-fill-brief', autoFillMarketingBrief);
router.post('/verify-media', verifyMediaUrl);
router.post('/scrape-product', scrapeAndAutoFillProduct);

export default router;

