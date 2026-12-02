/**
 * Backend base URL, e.g. http://localhost:8001 (iOS simulator),
 * http://10.0.2.2:8001 (Android emulator), or the LAN IP for physical devices.
 * Configured via EXPO_PUBLIC_API_URL in .env; restart `expo start` after changes.
 */
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? '';
