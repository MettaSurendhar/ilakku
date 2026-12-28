import app from '../../../app.json';
import { RELEASE, VERSION_NAME } from '../../release';

// A new APK must install over the old one, and phones must show the same version everywhere.
test('app.json carries the release number and name from src/release.ts', () => {
  expect(app.expo.version).toBe(VERSION_NAME);
  expect(app.expo.android.versionCode).toBe(RELEASE);
});

// Phones with the first APK (runtime 1.0.0) only accept updates made for 1.0.0.
test('the runtime stays fixed, so updates keep reaching the APKs already installed', () => {
  expect(app.expo.runtimeVersion).toBe('1.0.0');
});
