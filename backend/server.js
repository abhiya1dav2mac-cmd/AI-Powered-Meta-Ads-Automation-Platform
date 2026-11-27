import dotenv from 'dotenv';
dotenv.config({ override: true });
import http from 'http';
import app from './src/app.js';
import { connectDB } from './src/config/db.js';
import { initSocketServer } from './src/Services/socket.js';

await connectDB();

const httpServer = http.createServer(app);
initSocketServer(httpServer);

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}...`);
});

