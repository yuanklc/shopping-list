// Firebase web config (owner's own project: shopping-ai-proxy).
// The web apiKey is a project identifier, not a secret; access control is
// the Firestore security rules. Anonymous Auth must be enabled in the
// Firebase console for sign-in to work.
//
// FIREBASE_APP_ID is the Firestore path segment (artifacts/{appId}/...),
// kept as the original fallback so existing documents stay reachable.
// It is NOT the appId inside the config object below.
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDkvJ6oF-2jO6o9ggbWwZ1lYXW1VepB7GM',
  authDomain: 'shopping-ai-proxy.firebaseapp.com',
  projectId: 'shopping-ai-proxy',
  storageBucket: 'shopping-ai-proxy.firebasestorage.app',
  messagingSenderId: '719892348246',
  appId: '1:719892348246:web:ed14216e7f5f38a6daaaf7',
  measurementId: 'G-XRSXHDQ9M8',
};
window.FIREBASE_APP_ID = 'default-app-id';
