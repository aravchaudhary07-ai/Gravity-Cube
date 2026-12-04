import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    GoogleAuthProvider,
    signInWithPopup
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { auth } from "./firebase-config.js";

const form = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const signupBtn = document.getElementById("signup-btn");
const forgotBtn = document.getElementById("forgot-btn");
const googleBtn = document.getElementById("google-btn");
const statusMsg = document.getElementById("status-msg");
const googleProvider = new GoogleAuthProvider();

function showStatus(text, isError = false) {
    statusMsg.textContent = text;
    statusMsg.className = "status-msg " + (isError ? "error" : "success");
}

// Log in when clicking Enter
form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    try {
        await signInWithEmailAndPassword(auth, email, password);
        window.location.href = "MainPage.html";
    } catch (error) {
        showStatus(error.message, true);
    }
});

// Create a new account in Firebase
signupBtn.addEventListener("click", async () => {
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
        showStatus("Enter an email and password to sign up.", true);
        return;
    }

    try {
        await createUserWithEmailAndPassword(auth, email, password);
        showStatus("Account created! Now click Enter.", false);
    } catch (error) {
        showStatus(error.message, true);
    }
});

// Send a password reset email
forgotBtn.addEventListener("click", async () => {
    const email = emailInput.value.trim();
    if (!email) {
        showStatus("Enter your email first.", true);
        return;
    }

    try {
        await sendPasswordResetEmail(auth, email);
        showStatus("Password reset email sent! Check your inbox.", false);
    } catch (error) {
        showStatus(error.message, true);
    }
});

// Sign in with Google
googleBtn.addEventListener("click", async () => {
    try {
        await signInWithPopup(auth, googleProvider);
        window.location.href = "MainPage.html";
    } catch (error) {
        showStatus(error.message, true);
    }
});
