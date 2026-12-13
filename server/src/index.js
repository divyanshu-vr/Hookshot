import mongoose from 'mongoose';
import app from './app.js';

const PORT = process.env.PORT || 4000;
// 127.0.0.1, not localhost: Node may try IPv6 ::1 first, where MongoDB on Windows does not listen by default.
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hookshot';

await mongoose.connect(MONGODB_URI).catch((err) => {
  console.error(`Could not connect to MongoDB: ${err.message}`);
  process.exit(1);
});

// Express 5 passes listen errors (for example, port in use) to this callback.
app.listen(PORT, (err) => {
  if (err) throw err;
  console.log(`Hookshot server listening on http://localhost:${PORT}`);
});
