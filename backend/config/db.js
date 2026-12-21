const dns = require('dns');
const mongoose = require('mongoose');

/**
 * Connect to MongoDB using Mongoose.
 * Reads MONGO_URI from environment variables (supports local MongoDB and Atlas).
 */
const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error('MONGO_URI is not defined in environment variables.');
  }

  try {
    const conn = await mongoose.connect(mongoUri);
    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    // Some Windows environments report Node's DNS as 127.0.0.1, causing SRV lookup ECONNREFUSED for Atlas
    const isSrvDnsError =
      mongoUri.startsWith('mongodb+srv://') &&
      /querySrv\s+(ECONNREFUSED|ENOTFOUND|ETIMEOUT)/i.test(error.message);

    if (isSrvDnsError) {
      try {
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        const conn = await mongoose.connect(mongoUri);
        console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
        return conn;
      } catch (retryError) {
        console.error(`MongoDB connection error: ${retryError.message}`);
        throw retryError;
      }
    }

    console.error(`MongoDB connection error: ${error.message}`);
    throw error;
  }
};

module.exports = connectDB;
