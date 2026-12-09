import fs from 'node:fs'
import path from 'node:path'
import { isCloudinaryConfigured } from './cloudinary.js'
import { DATA_DIR } from './db.js'

// Until Cloudinary keys are set, uploaded images are saved next to the database.
export const useLocalUploads = !isCloudinaryConfigured
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads')

if (useLocalUploads) fs.mkdirSync(UPLOAD_DIR, { recursive: true })
