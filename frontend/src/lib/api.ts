import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3000/api' : '/api');

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 95000,
});

export const citizenApi = {
  reportDefect: (formData: FormData, progress?: (percent: number) => void) =>
    api.post('/citizen/report', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => {
        if (e.total) progress?.(Math.round((e.loaded * 100) / e.total));
      },
    }),
  trackComplaint: (complaintCode: string) => api.post('/citizen/track', { complaintCode }),
};

export const officerApi = {
  getAssessment: (id: string, signal: AbortSignal) =>
    api.get('/officer/complaints/' + encodeURIComponent(id) + '/assessment', { signal }),
  getDashboard: () => api.get('/officer/dashboard'),
  updateStatus: (id: string, data: any) => api.patch(`/officer/complaints/${id}/status`, data),
};
