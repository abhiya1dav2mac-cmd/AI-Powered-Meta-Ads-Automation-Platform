import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  createChatSession,
  getChatWithMessages,
  saveMessage,
  deleteChatSession,
} from '../src/Services/chatPersistenceService.js';
import { getChatById, deleteChat } from '../src/Controllers/Chat.js';

test('Chat Isolation: Multiple chats remain strictly isolated without leaking messages', async () => {
  // 1. Create two separate chat sessions
  const chatA = await createChatSession({
    userId: 'user_123',
    workspaceId: 'default',
    initialPrompt: 'Chat A Initial Question',
  });
  const chatB = await createChatSession({
    userId: 'user_123',
    workspaceId: 'default',
    initialPrompt: 'Chat B Initial Question',
  });

  const chatAId = String(chatA.id || chatA._id);
  const chatBId = String(chatB.id || chatB._id);

  assert.notEqual(chatAId, chatBId, 'Chat IDs must be unique');

  // 2. Save messages to Chat A
  await saveMessage({
    chatId: chatAId,
    role: 'user',
    content: 'Message A1 from user',
  });
  await saveMessage({
    chatId: chatAId,
    role: 'assistant',
    content: 'Response A1 from assistant',
  });

  // 3. Save messages to Chat B
  await saveMessage({
    chatId: chatBId,
    role: 'user',
    content: 'Message B1 from user',
  });
  await saveMessage({
    chatId: chatBId,
    role: 'assistant',
    content: 'Response B1 from assistant',
  });

  // 4. Retrieve Chat A and verify isolation
  const retrievedA = await getChatWithMessages(chatAId);
  assert.ok(retrievedA?.chat, 'Chat A must be found');
  assert.equal(retrievedA.messages.length, 2, 'Chat A must have exactly 2 messages');
  assert.equal(retrievedA.messages[0].content, 'Message A1 from user');
  assert.equal(retrievedA.messages[1].content, 'Response A1 from assistant');
  retrievedA.messages.forEach((m) => {
    assert.equal(String(m.chatId), chatAId, 'Message must belong strictly to Chat A');
  });

  // 5. Retrieve Chat B and verify isolation
  const retrievedB = await getChatWithMessages(chatBId);
  assert.ok(retrievedB?.chat, 'Chat B must be found');
  assert.equal(retrievedB.messages.length, 2, 'Chat B must have exactly 2 messages');
  assert.equal(retrievedB.messages[0].content, 'Message B1 from user');
  assert.equal(retrievedB.messages[1].content, 'Response B1 from assistant');
  retrievedB.messages.forEach((m) => {
    assert.equal(String(m.chatId), chatBId, 'Message must belong strictly to Chat B');
  });

  // Clean up
  await deleteChatSession(chatAId);
  await deleteChatSession(chatBId);
});

test('Cascade Delete: Deleting a chat permanently deletes session and all associated messages', async () => {
  const chat = await createChatSession({
    userId: 'user_456',
    workspaceId: 'default',
    initialPrompt: 'Chat to be cascade deleted',
  });
  const chatId = String(chat.id || chat._id);

  // Add 3 messages
  await saveMessage({ chatId, role: 'user', content: 'Msg 1' });
  await saveMessage({ chatId, role: 'assistant', content: 'Msg 2' });
  await saveMessage({ chatId, role: 'user', content: 'Msg 3' });

  // Verify they exist
  const beforeDelete = await getChatWithMessages(chatId);
  assert.ok(beforeDelete?.chat);
  assert.equal(beforeDelete.messages.length, 3);

  // Perform cascade delete
  const deleteResult = await deleteChatSession(chatId);
  assert.equal(deleteResult.success, true);
  assert.equal(deleteResult.deletedChatId, chatId);

  // Verify chat session and messages are completely gone
  const afterDelete = await getChatWithMessages(chatId);
  assert.equal(afterDelete, null, 'Chat session and messages must be null after deletion');

  // Deleting again returns notFound: true
  const secondDelete = await deleteChatSession(chatId);
  assert.equal(secondDelete.notFound, true);
});

test('Controller Validation: Rejects invalid ObjectId format with 400', async () => {
  let statusCode = null;
  let jsonResult = null;

  const mockRes = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      jsonResult = data;
      return this;
    },
  };

  // 1. getChatById with invalid ID
  await getChatById({ params: { chatId: 'invalid-non-hex-id-123' }, query: {} }, mockRes, () => {});
  assert.equal(statusCode, 400);
  assert.equal(jsonResult.success, false);
  assert.match(jsonResult.error, /invalid chatid/i);

  // 2. deleteChat with invalid ID
  statusCode = null;
  jsonResult = null;
  await deleteChat({ params: { chatId: 'invalid-non-hex-id-456' } }, mockRes, () => {});
  assert.equal(statusCode, 400);
  assert.equal(jsonResult.success, false);
  assert.match(jsonResult.error, /invalid chatid/i);

  // 3. deleteChat with non-existent valid ObjectId returns 404
  const nonExistentId = new mongoose.Types.ObjectId().toHexString();
  statusCode = null;
  jsonResult = null;
  await deleteChat({ params: { chatId: nonExistentId } }, mockRes, () => {});
  assert.equal(statusCode, 404);
  assert.equal(jsonResult.success, false);
  assert.match(jsonResult.error, /chat not found/i);
});
