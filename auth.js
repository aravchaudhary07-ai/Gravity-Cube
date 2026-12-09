import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    GoogleAuthProvider,
    signInWithPopup,
    updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { auth } from "./firebase-config.js";

const PILOT_PROFILE_KEY = "gravity_cube_pilot";
const CALLSIGNS = ["NOVA-RUNNER", "VOID-WALKER", "CUBIX-07", "ZERO-G", "APEX-FLIP", "QUANTUM-X"];

const form = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const callsignInput = document.getElementById("inputCallsign");
const callsignGroup = document.getElementById("callsignGroup");
const tabSignIn = document.getElementById("tabSignIn");
const tabSignUp = document.getElementById("tabSignUp");
const btnSubmitText = document.getElementById("btnSubmitText");
const forgotBtn = document.getElementById("forgot-btn");
const googleBtn = document.getElementById("google-btn");
const guestBtn = document.getElementById("btnGuestLogin");
const rollBtn = document.getElementById("btnRollCallsign");
const togglePwBtn = document.getElementById("togglePasswordBtn");
const statusMsg = document.getElementById("status-msg");
const warpOverlay = document.getElementById("warpOverlay");
const warpSub = document.getElementById("warpSub");

const googleProvider = new GoogleAuthProvider();
let mode = "signin";
let selectedAccent = "#00f0ff";

function showStatus(text, isError = false) {
    statusMsg.textContent = text;
    statusMsg.className = "status-msg " + (isError ? "error" : "success");
}

function setAccentColor(hex) {
    selectedAccent = hex;
    document.documentElement.style.setProperty("--accent-color", hex);
    document.documentElement.style.setProperty("--accent-glow", hex + "73");
    if (window.updatePlayerCubeColor) window.updatePlayerCubeColor(hex);
}

// Aura Swatches
document.querySelectorAll(".color-swatch").forEach((swatch) => {
    swatch.addEventListener("click", () => {
        document.querySelectorAll(".color-swatch").forEach((s) => s.classList.remove("active"));
        swatch.classList.add("active");
        setAccentColor(swatch.dataset.color);
    });
});

// Sign In / Create Account Tabs
function setMode(nextMode) {
    mode = nextMode;
    const isSignUp = mode === "signup";
    tabSignIn.classList.toggle("active", !isSignUp);
    tabSignUp.classList.toggle("active", isSignUp);
    tabSignIn.setAttribute("aria-selected", String(!isSignUp));
    tabSignUp.setAttribute("aria-selected", String(isSignUp));
    callsignGroup.classList.toggle("hidden", !isSignUp);
    btnSubmitText.textContent = isSignUp ? "CREATE PILOT ACCOUNT ➔" : "ENGAGE PILOT VISOR ➔";
    showStatus("");
}

tabSignIn.addEventListener("click", () => setMode("signin"));
tabSignUp.addEventListener("click", () => setMode("signup"));

rollBtn.addEventListener("click", () => {
    const pick = CALLSIGNS[Math.floor(Math.random() * CALLSIGNS.length)];
    callsignInput.value = pick + "-" + Math.floor(10 + Math.random() * 89);
});

togglePwBtn.addEventListener("click", () => {
    const isHidden = passwordInput.type === "password";
    passwordInput.type = isHidden ? "text" : "password";
});

function launchToHub(profileData) {
    localStorage.setItem(PILOT_PROFILE_KEY, JSON.stringify({
        ...profileData,
        accentColor: selectedAccent
    }));
    if (window.playSynthWarp) window.playSynthWarp();
    if (window.setWarpSpeed) window.setWarpSpeed(true);
    warpSub.textContent = `Welcome, ${profileData.callsign}`;
    warpOverlay.classList.add("active");
    setTimeout(() => {
        window.location.href = "MainPage.html";
    }, 650);
}

// Instant Guest Access
guestBtn.addEventListener("click", () => {
    const guestId = "GUEST-" + Math.floor(100 + Math.random() * 899);
    launchToHub({ callsign: guestId, provider: "GUEST", isGuest: true });
});

// Email Sign In or Create Account
form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
        showStatus("Enter your email and passcode.", true);
        return;
    }

    try {
        if (mode === "signup") {
            const cred = await createUserWithEmailAndPassword(auth, email, password);
            const callsign = callsignInput.value.trim() || email.split("@")[0];
            await updateProfile(cred.user, { displayName: callsign });
            launchToHub({ callsign, email, provider: "EMAIL", isGuest: false });
        } else {
            const cred = await signInWithEmailAndPassword(auth, email, password);
            const callsign = cred.user.displayName || email.split("@")[0];
            launchToHub({ callsign, email, provider: "EMAIL", isGuest: false });
        }
    } catch (error) {
        showStatus(error.message, true);
    }
});

// Forgot Password
forgotBtn.addEventListener("click", async () => {
    const email = emailInput.value.trim();
    if (!email) {
        showStatus("Enter your email address first.", true);
        return;
    }

    try {
        await sendPasswordResetEmail(auth, email);
        showStatus("Password reset email sent! Check your inbox.", false);
    } catch (error) {
        showStatus(error.message, true);
    }
});

// Google Sign-In
googleBtn.addEventListener("click", async () => {
    try {
        const cred = await signInWithPopup(auth, googleProvider);
        const callsign = cred.user.displayName || cred.user.email.split("@")[0];
        launchToHub({ callsign, email: cred.user.email, provider: "GOOGLE", isGuest: false });
    } catch (error) {
        showStatus(error.message, true);
    }
});
