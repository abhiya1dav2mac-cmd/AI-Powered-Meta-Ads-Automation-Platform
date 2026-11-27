import { configureStore } from '@reduxjs/toolkit';
import mcpReducer from './mcp.slice.js';
import chatReducer from './chat.slice.js';

export const Store = configureStore({
  reducer: {
    mcp: mcpReducer,
    chat: chatReducer,
  },
});

export const store = Store;
export default Store;