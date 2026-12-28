import jwt from 'jsonwebtoken';
import { reminders } from '../services/notification.service';
import { dispatch } from '../services/routing-worker';
import { processComplaint } from '../services/ml.service';
import { validateImage } from '../middlewares/upload.middleware';
import { Request, Response, NextFunction } from 'express';
import { ComplaintService, prisma } from '../services/complaint.service';
import { TrackComplaintSchema, CreateComplaintSchema } from '@repo/shared';
import { sendSuccess, sendError } from '../utils/response';

export const submitComplaint = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validatedData = CreateComplaintSchema.parse(req.body);

    if (!req.file) return sendError(res, null, 400, 'Image is required');
    if (!(await validateImage(req.file))) return sendError(res, null, 415, 'Invalid or unsupported image');
    const complaint = await ComplaintService.createComplaint(validatedData, req.file);
    await Promise.allSettled([
      processComplaint(prisma, complaint.complaintCode, req.file),
      dispatch(complaint.complaintCode),
    ]);
    void reminders({ complaintCode: complaint.complaintCode }).catch(() =>
      console.warn('Notification refresh pending'),
    );
    return sendSuccess(
      res,
      { complaintCode: complaint.complaintCode, createdAt: complaint.createdAt },
      201,
      'Complaint submitted successfully',
    );
  } catch (error) {
    next(error);
  }
};

export const trackComplaint = async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.set('Cache-Control', 'no-store');
    const input = TrackComplaintSchema.safeParse(req.body);
    if (!input.success) return sendError(res, null, 400, 'Enter a valid tracking ID.');
    const { complaintCode } = input.data;
    const complaints = await ComplaintService.trackComplaint(complaintCode);
    if (!complaints.length) return sendError(res, null, 404, 'No report matches that tracking ID.');
    if (res.locals.watchKey)
      res.set('X-Tracking', jwt.sign({ sub: complaintCode }, res.locals.watchKey, { expiresIn: '30m' }));
    return sendSuccess(res, complaints);
  } catch (error) {
    next(error);
  }
};
