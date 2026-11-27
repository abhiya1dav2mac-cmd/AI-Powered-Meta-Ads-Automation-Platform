import { Router } from 'express';
import {
  listChats,
  getChatById,
  getChatMessages,
  createChat,
  sendMessage,
  stopGeneration,
  deleteChat,
  getHistory,
  sendMessageHttp,
  clearHistory,
} from '../Controllers/Chat.js';

const router = Router();

// Static routes FIRST (before dynamic :chatId routes to prevent route collision)
router.get('/', listChats);
router.post('/', createChat);
router.get('/history', getHistory);
router.post('/message', sendMessage);
router.post('/send', sendMessageHttp);
router.post('/clear', clearHistory);

// Dynamic parameterized routes AFTER static routes
router.get('/:chatId/messages', getChatMessages);
router.get('/:chatId', getChatById);
router.post('/:chatId/stop', stopGeneration);
router.delete('/:chatId', deleteChat);

export default router;
