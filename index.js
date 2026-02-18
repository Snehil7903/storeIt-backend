import "dotenv/config";
import express from "express";
import cors from "cors";
import multer from "multer";
import { MongoClient, GridFSBucket } from "mongodb";
import { v4 as uuid } from "uuid";

const app = express();
app.use(cors());
app.use(express.json());

// limit upload size to 50MB
const upload = multer({
  limits: { fileSize: 50 * 1024 * 1024 }
});

// ---------------- MONGODB ----------------
const client = new MongoClient(process.env.MONGO_URI);
await client.connect();

const db = client.db("storeIt");
const bucket = new GridFSBucket(db);

// ---------------- ROUTES ----------------

// Generate token
app.get("/api/token", (req, res) => {
  res.json({ token: uuid() });
});

// Upload file
app.post("/api/upload/:token", upload.single("file"), (req, res) => {
  const { token } = req.params;

  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  const uploadStream = bucket.openUploadStream(token, {
    contentType: req.file.mimetype
  });

  uploadStream.end(req.file.buffer);

  res.json({
    success: true,
    token,
    fileName: req.file.originalname
  });
});

// Download file
app.get("/api/download/:token", async (req, res) => {
  const { token } = req.params;

  const file = await db.collection("fs.files").findOne({ filename: token });
  if (!file) {
    return res.status(404).json({ error: "File not found" });
  }

  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${file.filename}"`
  );
  res.setHeader(
    "Content-Type",
    file.contentType || "application/octet-stream"
  );

  const downloadStream = bucket.openDownloadStream(file._id);
  downloadStream.pipe(res);
});

// Delete file (MANUAL DELETE)
app.delete("/api/delete/:token", async (req, res) => {
  const { token } = req.params;

  const file = await db.collection("fs.files").findOne({ filename: token });
  if (!file) {
    return res.status(404).json({ error: "File not found" });
  }

  await bucket.delete(file._id);

  res.json({ success: true, message: "File deleted successfully" });
});

// ---------------- SERVER ----------------
const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});
