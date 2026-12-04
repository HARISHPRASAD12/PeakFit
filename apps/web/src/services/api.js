import axios from 'axios';

const http = axios.create({
  baseURL: (import.meta.env.VITE_API_ORIGIN || '').replace(/\/$/, '') + '/api/',
  withCredentials: true,
  timeout: 15000,
});

export async function loadHealth({ signal }) {
  const { data } = await http.get('health', { signal });
  if (data.status !== 'ok' || data.service !== 'peakfit-api') throw new Error('Unexpected API response.');
  return data;
}

export async function api(path, data, signal) {
  try {
    const response = await http.request({ url: path, method: data === undefined ? 'GET' : 'POST', data, signal });
    return response.status === 204 ? null : response.data;
  } catch (error) {
    if (error.response?.status === 401 && path === 'auth/me') return null;
    throw new Error(error.response?.data?.error?.message || 'Unable to reach PeakFit. Try again.');
  }
}

export function journalQuery(userId, day) {
  return {
    queryKey: ['journal', userId, day],
    queryFn: ({ signal }) => api('journal?date=' + day, undefined, signal),
    staleTime: 30000,
    retry: false,
  };
}

export async function photoRequest(slot, method, file, signal) {
  try {
    const result = await http.request({
      url: 'photos/' + slot, method, data: file, signal,
      headers: file ? { 'Content-Type': file.type } : undefined,
      responseType: method === 'GET' ? 'blob' : 'json',
    });
    return result.data;
  } catch (error) {
    throw new Error(error.response?.data?.error?.message || 'Unable to access this photo. Please try again.');
  }
}


