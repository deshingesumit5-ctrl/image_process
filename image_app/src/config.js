export const DEFAULT_API_URL = 'https://13.233.117.126.sslip.io/api';

export const API_URL = process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL;
export const API_BASE_URL = API_URL.replace(/\/api\/?$/, '');
export const MEDIA_BASE_URL = API_BASE_URL;

export function getCandidateApiUrls() {
  return [API_URL];
}

export const PRIMARY = '#1B5E20';