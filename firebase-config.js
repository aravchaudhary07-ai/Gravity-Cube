import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Paste your Firebase config from Project Settings -> Your apps -> Web app
const firebaseConfig = {
    apiKey: "AIzaSyDZubOW01cJJ4unij2ABn1rds-hFiZ71ug",
    authDomain: "gravity-cube-web.firebaseapp.com",
    projectId: "gravity-cube-web",
    storageBucket: "gravity-cube-web.firebasestorage.app",
    messagingSenderId: "325925982947",
    appId: "1:325925982947:web:9e9650e5016365e940abd6"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const ADMIN_UID = "z3jKOzSVltgxTwxlimlGEzwvHVt1";
