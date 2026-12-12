import axios from 'axios';
import { auth } from './firebase';

/**
 * Axios client for the store's own /api routes.
 * Adds the signed-in customer's Firebase ID token so the server can check
 * who is buying (or whether they are an admin).
 */
export const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use(async (config) => {
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

export function apiError(err: any, fallback = 'Something went wrong. Please try again.') {
  return err?.response?.data?.error || fallback;
}
