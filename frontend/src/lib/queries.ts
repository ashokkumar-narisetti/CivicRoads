import { api } from './api';
// Each accepted session has its own in-memory generation. Only filter options
// survive the last subscriber. Case, workload and account reads are always fresh.
type Entry = { controller: AbortController; users: number; promise: Promise<unknown>; expires: number };
const reads = new Map<string, Entry>();
export function resetQueries() {
  reads.clear();
}
export function subscribe(url: string, params: object, version: number) {
  const key = JSON.stringify([url, params, version]);
  let item = reads.get(key);
  if (!item || item.expires < Date.now()) {
    const controller = new AbortController();
    const request: Entry = {
      controller,
      users: 0,
      expires: Infinity,
      promise: api.get(url, { params, signal: controller.signal }).then(
        (r) => {
          request.expires = Date.now() + (url === '/admin/lookups' ? 30000 : 0);
          if (url !== '/admin/lookups' && reads.get(key) === request) reads.delete(key);
          return r.data.data;
        },
        (e) => {
          if (reads.get(key) === request) reads.delete(key);
          throw e;
        },
      ),
    };
    item = request;
    reads.set(key, item);
  }
  const current = item;
  current.users++;
  return {
    promise: current.promise,
    release: () => {
      current.users--;
      queueMicrotask(() => {
        if (!current.users && current.expires === Infinity) {
          current.controller.abort();
          if (reads.get(key) === current) reads.delete(key);
        }
      });
    },
  };
}
