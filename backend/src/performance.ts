import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { PrismaClient } from '@repo/database';
export const profiling = process.env.PERF_LOG === '1' && process.env.NODE_ENV !== 'production';
const context = new AsyncLocalStorage<{ ms: Record<string, number>; counts: Record<string, number> }>();
export function start(label: string) {
  const entry = context.getStore(),
    t = performance.now();
  return () => {
    if (entry) entry.ms[label] = (entry.ms[label] || 0) + performance.now() - t;
  };
}
export async function timed<T>(label: string, fn: () => Promise<T>) {
  if (!profiling) return fn();
  const end = start(label);
  try {
    return await fn();
  } finally {
    end();
  }
}
export function instrument(db: PrismaClient) {
  if (profiling)
    db.$use(async (p, next) => {
      const store = context.getStore();
      const k = (p.model || 'raw') + '.' + p.action;
      if (store) store.counts[k] = (store.counts[k] || 0) + 1;
      return timed('prisma', () => next(p));
    });
}
export const monitor: RequestHandler = (req, res, next) => {
  const id = randomUUID(),
    t = performance.now(),
    ms: Record<string, number> = { origin: t },
    counts = {};
  res.set('X-Request-Id', id);
  context.run({ ms, counts }, () => {
    const send = res.send.bind(res),
      json = res.json.bind(res);
    let before = 0;
    res.json = (v) => {
      before = performance.now();
      return json(v);
    };
    res.send = (v) => {
      if (before) ms.serialize = performance.now() - before;
      return send(v);
    };
    const headers = res.writeHead;
    res.writeHead = function (...args: any[]) {
      ms.headers = performance.now() - t;
      ms.handler = Math.max(
        0,
        ms.headers - (ms.parse || 0) - (ms.auth || 0) - (ms.role || 0) - (ms.serialize || 0),
      );
      res.setHeader(
        'Server-Timing',
        Object.entries(ms)
          .filter(([k]) => k !== 'origin')
          .map(([k, v]) => k + ';dur=' + v.toFixed(2))
          .join(', '),
      );
      return Reflect.apply(headers, res, args);
    } as typeof headers;
    res.once('finish', () => {
      delete ms.origin;
      console.log(
        JSON.stringify({
          perf: true,
          id,
          method: req.method,
          route: String(req.route?.path || 'other'),
          status: res.statusCode,
          ms,
          counts,
          total: performance.now() - t,
          bytes: Number(res.getHeader('content-length') || 0),
        }),
      );
    });
    next();
  });
};
export const parsed: RequestHandler = (_req, _res, next) => {
  const s = context.getStore();
  if (s) s.ms.parse = performance.now() - s.ms.origin;
  if (s) delete s.ms.origin;
  next();
};
