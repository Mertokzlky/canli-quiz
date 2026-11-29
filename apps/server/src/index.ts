import { createServer } from 'node:http';
import { createApp } from './app';
import { prisma } from './db';
import { startDemoCleanup } from './demo';
import { env } from './env';
import { createSocketServer } from './socket';

const app = createApp();
const httpServer = createServer(app);
const { io, games } = createSocketServer(httpServer);
const stopDemoCleanup = startDemoCleanup();

httpServer.listen(env.PORT, () => {
  console.log(`Sunucu http://localhost:${env.PORT} adresinde çalışıyor`);
});

function shutdown() {
  console.log('Kapatılıyor...');
  stopDemoCleanup();
  games.shutdown();
  io.close();
  httpServer.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
