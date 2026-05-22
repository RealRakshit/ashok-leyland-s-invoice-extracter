import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { invoiceRouter } from "./routes/invoices.js";

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(
  cors({
    origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
    credentials: true,
  })
);
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/invoices", invoiceRouter);

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("Missing MONGODB_URI in environment");
  process.exit(1);
}

try {
  await mongoose.connect(uri, {
    dbName: process.env.MONGODB_DB || "invoices_db",
    serverSelectionTimeoutMS: 15_000,
  });
} catch (err) {
  console.error("\nMongoDB connection failed:", err.message);
  if (
    err.code === "ENOTFOUND" ||
    /ENOTFOUND|querySrv/i.test(String(err.message || ""))
  ) {
    console.error(`
This is usually a wrong or placeholder connection string.
If MONGODB_URI still contains "cluster.mongodb.net" from .env.example, replace it
with your Atlas string (host looks like cluster0.abcd123.mongodb.net).
Copy it from Atlas → Database → Connect → Drivers.`);
  }
  process.exit(1);
}

const server = app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`
Port ${PORT} is already in use by another process.
Fix: set a free port in server/.env, e.g. PORT=5001
Or stop the program using port ${PORT} (Windows: netstat -ano | findstr :${PORT})`);
  } else {
    console.error("Server failed to start:", err);
  }
  process.exit(1);
});
