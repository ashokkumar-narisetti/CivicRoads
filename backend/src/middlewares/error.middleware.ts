import { WorkflowError } from '../services/workflow.service';
import { Request, Response, NextFunction } from 'express';
import { sendError } from '../utils/response';

export const errorHandler = (err: any, req: Request, res: Response, _next: NextFunction) => {
  if (err.type === 'entity.too.large') return sendError(res, null, 413, 'Request exceeds size limit.');
  if (err.name === 'ZodError' && req.originalUrl.startsWith('/api/admin/boundaries'))
    return sendError(res, null, 400, err.issues[0].path.join('.') + ' ' + err.issues[0].message);
  if (err instanceof WorkflowError) return sendError(res, null, err.code, err.message);
  if (err.code === 'P2002') return sendError(res, null, 409, 'Account details already registered.');
  if (err.type === 'entity.parse.failed') return sendError(res, null, 400, 'Invalid request.');
  if (err.name === 'ZodError' && !req.path.startsWith('/api/citizen/'))
    return sendError(res, null, 400, 'Check the submitted details.');
  // Zod schema validation failure
  if (err.name === 'ZodError') {
    const field = err.issues[0]?.path[0];
    const message = (
      {
        citizenName: 'Enter your full name.',
        latitude: 'Check your latitude.',
        longitude: 'Check your longitude.',
        locationConfirmed: 'Confirm the pothole location.',
        locationSource: 'Select your location again.',
        locationCapturedAt: 'Capture your location again.',
        locationAccuracyMeters: 'Check GPS accuracy.',
      } as Record<string, string>
    )[field];
    return sendError(res, err.errors, 400, message || 'Check your report details.');
  }

  // Multer: file too large
  if (err.code === 'LIMIT_FILE_SIZE') {
    return sendError(res, null, 413, 'File too large. Maximum size is 5 MB.');
  }

  // Multer / upload middleware: unsupported MIME type
  if (err.message === 'Only JPEG, PNG and WebP images are accepted') {
    return sendError(res, null, 415, err.message);
  }

  if (err.name === 'MulterError' || err.message === 'Unexpected end of form') {
    return sendError(res, null, 400, 'Invalid multipart upload');
  }
  if (err.message === 'Upload failed') return sendError(res, null, 502, 'Image upload failed. Please retry.');
  if (err.name === 'PrismaClientInitializationError' || ['P1001', 'P1002', 'P2024'].includes(err.code)) {
    return sendError(res, null, 503, 'Database unavailable. Please retry later.');
  }
  return sendError(res, null, 500, 'Unable to process request. Please retry.');
};
