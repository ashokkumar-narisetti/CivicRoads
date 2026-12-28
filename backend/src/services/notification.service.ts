import { Prisma } from '@repo/database';
import { prisma as db } from './complaint.service';
import type { Request } from 'express';
import { scope } from './portal.service';

export async function reminders(where: Prisma.ComplaintWhereInput) {
  const rows = await db.complaint.findMany({
    where: {
      ...where,
      assignedOfficerId: where.assignedOfficerId ?? { not: null },
      status: { notIn: ['REJECTED', 'COMPLETED'] },
    },
    select: {
      id: true,
      assignedOfficerId: true,
      complaintCode: true,
      routingRevision: true,
      verificationStatus: true,
      aiAssessment: true,
      workOrder: { select: { expectedAt: true } },
    },
  });
  const data: Prisma.NotificationCreateManyInput[] = [];
  for (const r of rows) {
    const add = (key: string, text: string) =>
      data.push({
        officerId: r.assignedOfficerId!,
        complaintId: r.id,
        eventKey: r.id + '/' + r.routingRevision + '/' + key,
        message: r.complaintCode + ' / ' + text,
      });
    add('assignment', r.routingRevision > 1 ? 'Complaint reassigned to you' : 'New complaint assigned');
    if (r.verificationStatus === 'PENDING') {
      add('verification', 'Assessment awaiting verification');
      if ((r.aiAssessment as { overallSeverity?: string } | null)?.overallSeverity === 'SEVERE')
        add('severe', 'Severe preliminary assessment. Review required.');
    }
    if (r.workOrder) {
      const deadline = r.workOrder.expectedAt;
      const hours = (deadline.getTime() - Date.now()) / 3600000;
      if (hours <= 48)
        add(
          (hours < 0 ? 'overdue' : 'due') + deadline.toISOString(),
          hours < 0 ? 'Work order overdue' : 'Work order due within 48 hours',
        );
    }
  }
  if (data.length) await db.notification.createMany({ data, skipDuplicates: true });
}
export function notificationScope(req: Request) {
  return { officerId: req.user!.userId, OR: [{ complaintId: null }, { complaint: scope(req) }] };
}
