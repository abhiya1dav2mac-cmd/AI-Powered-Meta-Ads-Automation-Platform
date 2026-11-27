# AI-Powered Meta Ads Automation Platform

An autonomous, full-stack AI-driven platform for Meta Ads performance marketing and campaign automation. Powered by Claude Sonnet, Meta Ads MCP Server, and real-time dashboard analytics.

## 🚀 Overview

The **AI-Powered Meta Ads Automation Platform** integrates AI agents with the Meta Marketing API and Claude AI to deliver end-to-end ad campaign automation, audience insights, creative generation, real-time performance analytics, and automated optimization.

### Key Capabilities
- **Autonomous Campaign Management**: Create, launch, pause, and optimize Meta Ads campaigns via natural language or autonomous workflows.
- **AI Agent Intelligence**: Powered by Claude Sonnet for diagnosing delivery issues, ad creative suggestions, and performance forecasting.
- **Meta Ads MCP Integration**: Directly interfaces with Meta Ads via Model Context Protocol (MCP) server integration (`https://mcp.facebook.com/ads`).
- **Omnichannel Assets**: Google Drive & Sheets integration for asset ingestion and tracking.
- **Interactive Dashboard**: Modern React + Vite frontend for campaign visualization, channel health, and live chat interface with the AI agent.

---

## 🛠️ Tech Stack

- **Backend**: Node.js, Express, Socket.IO, MongoDB / In-memory fallback, Meta Graph API v22.0
- **AI Engine**: Anthropic Claude API (`claude-sonnet-5-5`), Meta MCP Server
- **Frontend**: React, Vite, Tailwind CSS, Lucide Icons, Socket.IO Client
- **Integrations**: Meta Graph API, Google Drive & Google Sheets API

---

## 📁 Project Structure

```
├── backend/
│   ├── src/                 # Express controllers, routes, agent core, MCP clients
│   ├── storage/             # Creative assets and uploads
│   ├── tests/               # Backend integration and unit tests
│   ├── .env.example         # Environment template
│   ├── package.json
│   └── server.js            # Entry point
├── frontend/
│   ├── src/                 # React UI components, hooks, chat & dashboard
│   ├── public/              # Static assets
│   ├── .env.example         # Frontend environment template
│   ├── package.json
│   └── vite.config.js
├── .gitignore
└── README.md
```

---

## ⚡ Getting Started

### 1. Prerequisites
- Node.js (v18+)
- npm or yarn
- Anthropic API Key
- Meta App credentials (Meta for Developers)

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
# Edit .env with your Anthropic key, Meta App credentials, and MongoDB URI
npm install
npm run dev # or npm start
```

### 3. Frontend Setup
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Visit `http://localhost:5173` to access the platform.

---

## 🔒 Security Notice
Make sure to never commit `.env` files or sensitive API credentials to public repositories. Always use `.env.example` as a template for deployment environments.
