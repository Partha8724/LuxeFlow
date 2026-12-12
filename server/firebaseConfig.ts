// The server's copy of the two Firebase settings it needs. It can't import
// firebase-applet-config.json directly: Vercel runs the API as plain ES modules,
// and Node refuses a JSON import without an import attribute, which crashed the
// whole API on start. Keep these in step with firebase-applet-config.json.
export const firebaseConfig = {
  projectId: process.env.FIREBASE_PROJECT_ID || 'gen-lang-client-0202628387',
  firestoreDatabaseId: process.env.FIRESTORE_DATABASE_ID || 'ai-studio-luxeflowhighendg-cbb52f31-19b1-449f-aa78-f135a07122e7',
};
