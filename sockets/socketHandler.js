function socketHandler(io) {
  io.on("connection", (socket) => {
    console.log("New client connected:", socket.id);
    
    // Register user to their private room (for targeted notifications)
    socket.on("register", (userId) => {
      if (userId) {
        socket.join(userId.toString());
        console.log(`Socket ${socket.id} joined private room ${userId}`);
      }
    });

    // Handle save/unsave events
    socket.on('postSaved', (postId) => {
      io.emit('postSaved', postId);
    });
    
    socket.on('postUnsaved', (postId) => {
      io.emit('postUnsaved', postId);
    });
    
    socket.on("message", (data) => {
      io.emit("message", data); // Broadcast to all clients
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
    });
  });
}

module.exports = socketHandler;