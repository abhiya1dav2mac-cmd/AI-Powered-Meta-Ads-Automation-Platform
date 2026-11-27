import mongoose from 'mongoose';


export let isMongoConnected = false;

export async function connectDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    isMongoConnected = true;
    console.log('✅ MongoDB connected');
  } catch (err) {
    isMongoConnected = false;
    console.error('MongoDB connection error:', err.message);
  }
}