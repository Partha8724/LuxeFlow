import axios from 'axios';
import { auth } from './firebase';

/**
 * Axios instance for our own backend. Automatically attaches the signed-in
 * user's Firebase ID token so the server can verify who is calling.
 */
export const api = axios.create({ baseURL: '/api', timeout: 30_000 });

api.interceptors.request.use(async config => {
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

/** Pulls a human-readable message out of an API error. */
export function apiErrorMessage(err: any, fallback = 'Something went wrong. Please try again.') {
  return err?.response?.data?.error || fallback;
}
