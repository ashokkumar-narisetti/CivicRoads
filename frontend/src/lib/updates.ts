import { api } from './api';
import axios from 'axios';
import { resetQueries } from './queries';

export function poll(run: (signal: AbortSignal) => Promise<void>, immediate = false) {
  const controller = new AbortController();
  const delay = import.meta.env.VITE_ACADEMIC === '1' ? 1050 : 5000;
  let wait = delay;
  async function tick() {
    if (controller.signal.aborted) return;
    try {
      if (!document.hidden) await run(controller.signal);
      wait = delay;
    } catch (e) {
      if (axios.isAxiosError(e) && [401, 403, 404].includes(e.response?.status ?? 0)) return;
      wait = Math.min(30000, wait * 2);
    }
    if (!controller.signal.aborted) timer = window.setTimeout(tick, wait);
  }
  let timer = window.setTimeout(tick, immediate ? 0 : delay);
  return () => {
    controller.abort();
    clearTimeout(timer);
  };
}
export const updateEvent = 'civic:refresh';
export function follow(role: string) {
  let last: string | undefined;
  return poll(async (signal) => {
    const { data } = await api.get('/' + role.toLowerCase() + '/changes', { signal, timeout: 10000 });
    if (signal.aborted) return;
    if (last !== undefined && last !== data.data) {
      resetQueries();
      window.dispatchEvent(new Event(updateEvent));
    }
    last = data.data;
  }, true);
}
