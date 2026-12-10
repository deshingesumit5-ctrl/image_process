export const DEFAULT_API_URL = 'https://image-admin-panel-6ib5.onrender.com/api';

export const API_URL = process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL;
export const API_BASE_URL = API_URL.replace(/\/api\/?$/, '');
export const MEDIA_BASE_URL = API_BASE_URL;

export function getCandidateApiUrls() {
  return [API_URL];
}

export const PRIMARY = '#1B5E20';