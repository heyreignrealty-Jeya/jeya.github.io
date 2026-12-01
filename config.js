/* Bedspace Manager – database connection
   ------------------------------------------------------------------
   Leave this as it is to keep records on each device only (no login).
   To sync across phones with a login, replace the PASTE_... values
   with the firebaseConfig from your Firebase project
   (Project settings → Your apps → Web app). See SETUP-GUIDE.html.
   These values are not passwords; your data is protected by the
   Firestore rules and the sign-in screen. */
window.BEDSPACE_FIREBASE = {
  apiKey: "PASTE_API_KEY",
  authDomain: "PASTE_PROJECT_ID.firebaseapp.com",
  projectId: "PASTE_PROJECT_ID",
  storageBucket: "PASTE_PROJECT_ID.appspot.com",
  messagingSenderId: "PASTE_SENDER_ID",
  appId: "PASTE_APP_ID"
};
