import multer from 'multer';
import sharp from 'sharp';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const formats = ['image/jpeg', 'image/png', 'image/webp'];
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 12, fieldSize: 10000 },
  fileFilter: (_req, file, cb) => {
    if (formats.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPEG, PNG and WebP images are accepted'));
  },
});

export async function validateImage(file: Express.Multer.File) {
  try {
    const image = sharp(file.buffer, { limitInputPixels: 50000000, failOn: 'warning' });
    const metadata = await image.metadata();
    if ('image/' + metadata.format !== file.mimetype || (metadata.pages ?? 1) !== 1) return false;
    // Decode fully to reject truncated images and strip location metadata.
    file.buffer = await image.rotate().toBuffer();
    return true;
  } catch {
    return false;
  }
}

export const storage = {
  async save(file: Express.Multer.File, publicId: string) {
    const result = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          public_id: publicId,
          resource_type: 'image',
          overwrite: false,
          timeout: 30000,
          allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
        },
        (error, response) => {
          if (error || !response?.secure_url) reject(new Error('Upload failed'));
          else resolve(response);
        },
      );
      stream.on('error', reject);
      stream.end(file.buffer);
    });
    file.path = result.secure_url;
  },
  async remove(publicId: string) {
    const response = await cloudinary.uploader.destroy(publicId);
    if (!['ok', 'not found'].includes(response.result)) throw new Error('Cleanup failed');
  },
};
