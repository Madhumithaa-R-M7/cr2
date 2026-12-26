import mongoose from 'mongoose';

let isConnected = false;

export async function connectDB(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is required. Set it in server/.env or your deployment environment.');
  }
  if (isConnected && mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  mongoose.set('strictQuery', true);

  mongoose.connection.on('disconnected', () => {
    isConnected = false;
  });

  await mongoose.connect(uri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 15000,
    socketTimeoutMS: 45000,
  });

  isConnected = true;
  return mongoose.connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    isConnected = false;
  }
}
