require('dotenv').config();
const { Server } = require('socket.io');
const socketHandler = require('../sockets/socketHandler');
const { isOriginAllowed } = require('./Cors');

let io;
const initializeSocket = (server) => {
  io = new Server(server, {
    transports: ['polling', 'websocket'],
    allowEIO3: true,
    cors: {
      origin: function (origin, callback) {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Not allowed by CORS: ${origin}`));
        }
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  socketHandler(io);

  return io;
};

const getIO = () => {
  if (!io) {
    throw new Error('Socket.io not initialized!');
  }
  return io;
};

module.exports = { initializeSocket, getIO };
