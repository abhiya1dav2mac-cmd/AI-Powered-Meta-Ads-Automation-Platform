import dotenv from 'dotenv';
dotenv.config({ override: true });
import express from 'express';
import cors from 'cors';
import metaMcpRoutes from './Routers/MetaMcp.Routes.js';
import googleAuthRoutes from './Routers/GoogleAuth.Routes.js';
import chatRoutes from './Routers/Chat.Route.js';
import canvasRoutes from './Routers/Canvas.Route.js';
import agentRoutes from './Routers/Agent.Route.js';
import { handleOAuthCallback, handleDirectSheetBatchUpload } from './Controllers/Metamcp.js';
import { handleGoogleOAuthCallback, handleDriveMediaProxy } from './Controllers/GoogleAuth.js';
import { parseSpreadsheet, getWorksheetsMetadata, scrapeAndAutoFillProduct } from './Controllers/Canvas.js';
import { errorHandler } from './Middleware/errorHandler.js';

const app = express();

const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
].filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (
      allowedOrigins.includes(origin) ||
      origin.includes('localhost') ||
      origin.includes('127.0.0.1') ||
      origin.includes('ngrok')
    ) {
      return callback(null, true);
    }
    return callback(null, true);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'Mcp-Session-Id',
    'ngrok-skip-browser-warning',
    'bypass-tunnel-reminder',
    'x-requested-with',
  ],
  credentials: true,
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'newton-ai-backend', mcpTarget: process.env.META_MCP_SERVER_URL });
});

// Meta OAuth callback routes (supports all common callback endpoints)
app.get('/api/channels/meta/callback', handleOAuthCallback);
app.get('/channels/meta/callback', handleOAuthCallback);
app.get('/auth/callback', handleOAuthCallback);
app.get('/api/mcp/callback', handleOAuthCallback);

// Zero-Token Direct Execution Endpoint for Worksheet Batch Ad Creation
app.post('/api/meta/upload-sheet-batch', handleDirectSheetBatchUpload);

// Google OAuth callback routes
app.get('/api/channels/google/callback', handleGoogleOAuthCallback);
app.get('/channels/google/callback', handleGoogleOAuthCallback);
app.get('/api/channels/googleDrive/callback', handleGoogleOAuthCallback);
app.get('/channels/googleDrive/callback', handleGoogleOAuthCallback);

// Signed HTTPS Media Proxy for Google Drive Creatives (Meta Ads MCP)
app.get('/api/data-warehouse/drive-proxy/:fileId', handleDriveMediaProxy);
app.get('/api/canvas/drive-proxy/:fileId', handleDriveMediaProxy);
app.get('/data-warehouse/drive-proxy/:fileId', handleDriveMediaProxy);

// Data warehouse parse & discovery endpoints
app.post('/api/data-warehouse/parse-google-sheet', parseSpreadsheet);
app.post('/api/data-warehouse/parse-sheets', parseSpreadsheet);
app.get('/api/data-warehouse/sheets/:spreadsheetId/worksheets', getWorksheetsMetadata);
app.get('/api/canvas/sheets/:spreadsheetId/worksheets', getWorksheetsMetadata);

// Product URL Scraper & AI Extractor endpoints
app.post('/api/products/scrape-url', scrapeAndAutoFillProduct);
app.post('/api/products/scrape-product', scrapeAndAutoFillProduct);

// API Routers
app.use('/api/channels/google', googleAuthRoutes);
app.use('/api/mcp', metaMcpRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/canvas', canvasRoutes);
app.use('/api/agent', agentRoutes);

app.use(errorHandler);

export default app;