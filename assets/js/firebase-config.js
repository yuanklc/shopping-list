// Firebase web config for GitHub Pages deployment.
//
// The original hosting environment injected __firebase_config / __app_id at
// runtime; GitHub Pages does not, so without this file the app runs in
// local-only mode. To re-enable cloud sync WITHOUT losing existing data,
// paste the SAME Firebase project's web config below and keep
// FIREBASE_APP_ID identical to the original app id: item/note documents live
// under artifacts/{appId}/users/{uid}/... and
// artifacts/{appId}/public/data/rooms_{roomCode}, and those paths are
// unchanged in firebase-sync.js. A different project or app id means an
// empty database, not a migration.
//
// The web apiKey is a project identifier, not a secret; access control is
// the Firestore security rules. Anonymous Auth must be enabled in the
// Firebase console for sign-in to work.
window.FIREBASE_CONFIG = null;
// window.FIREBASE_CONFIG = {
//   apiKey: '',
//   authDomain: '',
//   projectId: '',
//   storageBucket: '',
//   messagingSenderId: '',
//   appId: '',
// };
window.FIREBASE_APP_ID = 'default-app-id';
