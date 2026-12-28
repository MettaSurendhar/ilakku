import { Platform } from 'react-native';

/**
 * Whether this version can use the Ilakku server: imports, AI, voice answers, app updates and usage records.
 * The web version can't, because the server refuses requests from browsers. There, everything that needs
 * it is hidden and nothing is sent; practice, tests, progress, reading aloud and backups all work.
 */
export const HAS_SERVER = Platform.OS !== 'web';

/** Where the Android app is downloaded. */
export const DOWNLOAD_URL = 'https://ilakku-app.onrender.com/#download';
