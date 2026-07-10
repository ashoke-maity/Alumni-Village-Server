require('dotenv').config();
const { Server } = require('socket.io');

let io;
const initializeSocket = (server) => {
  const allowedOrigins = [
    process.env.CLIENT_ROUTE,
    process.env.ADMIN_CLIENT_ROUTE || 'http://localhost:5174',
    process.env.SUPERADMIN_CLIENT_ROUTE || 'http://localhost:5175'
  ].filter(Boolean);

  io = new Server(server, {
    cors: {
      origin: function (origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
      },
      methods: ["GET", "POST"],
      credentials: true
    },
  });

  io.on('connection', (socket) => {
    console.log('user connected:', socket.id);

    socket.on('disconnect', () => {
      console.log('user disconnected:', socket.id);
    });
  });

  return io;
};

const getIO = () => {
  if (!io) {
    throw new Error("Socket.io not initialized!");
  }
  return io;
};

module.exports = { initializeSocket, getIO };
