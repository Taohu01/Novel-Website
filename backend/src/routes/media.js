import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Router } from 'express'
import multer from 'multer'
import { uploadBuffer } from '../lib/cloudinary.js'
import { UPLOAD_DIR, useLocalUploads } from '../lib/uploads.js'

const router = Router()

const EXTENSIONS = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' }

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype in EXTENSIONS),
})

router.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose one image (PNG, JPG, WebP or GIF, max 5 MB).' })

  if (useLocalUploads) {
    // Server-generated name: the client's filename is never used as a path.
    const name = randomUUID() + EXTENSIONS[req.file.mimetype]
    await fs.writeFile(path.join(UPLOAD_DIR, name), req.file.buffer)
    return res.status(201).json({ url: `/api/uploads/${name}` })
  }

  const result = await uploadBuffer(req.file.buffer, `users/${req.user.id}`)
  res.status(201).json({ url: result.secure_url })
})

export default router
