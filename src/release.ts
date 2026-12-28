// This version of the app, as a number that goes up by one with every update you publish.
// Raise it in the same change you send with `eas update` (or build into a new APK), then publish
// the same number with its "what's new" points from the owner's web page (/usage on the server). Apps below it offer the update.
// app.json keeps the same two values ("version" and android "versionCode"), so a new APK installs over the old one;
// a test checks they match. runtimeVersion stays "1.0.0" until a change needs a new APK (see README, Sending an update).
export const RELEASE = 9;
/** The name people see for this version. */
export const VERSION_NAME = '1.8';
