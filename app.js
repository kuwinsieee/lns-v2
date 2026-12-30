/* ==========================================
   LITTLE NOTES STUDIO - CORE APPLICATION LOGIC
   ========================================== */

// Gemini API key hanya dipakai saat testing lokal (Live Server) lewat config.env (di-ignore .gitignore).
// Saat di-deploy ke Vercel, chat diproses lewat /api/chat (server-side) sehingga API key 100% tersembunyi.
let GEMINI_API_KEY = "";

// Helper to check if a Gemini API key looks configured (supports AIzaSy..., AQ..., etc.)
function isGeminiKeyValid(key) {
    if (!key) return false;
    const cleanKey = key.trim();
    return cleanKey.length >= 20 && !cleanKey.includes("YOUR_") && !cleanKey.includes(" ");
}

function isLocalStaticDev() {
    const host = window.location.hostname;
    return host === 'localhost' || host === '127.0.0.1' || window.location.protocol === 'file:';
}

// Load Gemini API Key from config.env dynamically (only for local development using Live Server)
let envLoadedPromise = null;
async function loadEnv() {
    if (!isLocalStaticDev()) return;

    try {
        const response = await fetch('config.env');
        if (response.ok) {
            const text = await response.text();
            const lines = text.split(/\r?\n/);
            for (const line of lines) {
                const trimmedLine = line.trim();
                // Skip empty lines and comments
                if (!trimmedLine || trimmedLine.startsWith('#')) continue;
                
                const eqIndex = trimmedLine.indexOf('=');
                if (eqIndex !== -1) {
                    const key = trimmedLine.slice(0, eqIndex).trim();
                    const value = trimmedLine.slice(eqIndex + 1).trim();
                    if (key === 'GEMINI_API_KEY') {
                        const parsedValue = value.replace(/^['"]|['"]$/g, '').trim();
                        if (isGeminiKeyValid(parsedValue)) {
                            GEMINI_API_KEY = parsedValue;
                            console.log("[Melo AI] Loaded local GEMINI_API_KEY from config.env");
                        }
                        break;
                    }
                }
            }
        }
    } catch (error) {
        // Silent fallback on local dev
    }
}

// Call loadEnv for local dev fallback
envLoadedPromise = loadEnv();

// --- Global State ---
let audioCtx = null;
let activeRefSource = null; // for playing reference tones
let referenceNode = null;   // Reference Gain node
let micStream = null;
let micSource = null;
let micAnalyser = null;
let micIntervalId = null;
let micTunerActive = false;
let smoothedCents = 0;
let tunerInTuneSoundPlayed = false;

// Global state variables for tuner stability and in-tune lock
let stableNoteName = "";
let noteSwitchCounter = 0;
let inTuneLockActive = false;
let inTuneLockEndTime = 0;
let inTuneLockNote = "";

// Audio synthesis cache for Karplus-Strong
const synthBufferCache = {};

// Chords database
const CHORDS_DB = {
    // ==========================================
    // 1. MAYOR (MAJOR)
    // ==========================================
    "C": {
        name: "C Major",
        mood_id: "Ceria & Stabil",
        mood_en: "Bright & Stable",
        frets: ['x', 3, 2, 0, 1, 0],
        fingers: [null, 3, 2, null, 1, null],
        tips_id: ["Jari manis di senar 5 fret 3.", "Jari tengah di senar 4 fret 2.", "Jari telunjuk di senar 2 fret 1.", "Senar 6 tidak dibunyikan."],
        tips_en: ["Ring finger on string 5 fret 3.", "Middle finger on string 4 fret 2.", "Index finger on string 2 fret 1.", "String 6 is not played."]
    },
    "A": {
        name: "A Major",
        mood_id: "Hangat & Terang",
        mood_en: "Warm & Bright",
        frets: ['x', 0, 2, 2, 2, 0],
        fingers: [null, null, 1, 2, 3, null],
        tips_id: ["Jari telunjuk di senar 4 fret 2.", "Jari tengah di senar 3 fret 2.", "Jari manis di senar 2 fret 2.", "Senar 6 tidak dibunyikan."],
        tips_en: ["Index finger on string 4 fret 2.", "Middle finger on string 3 fret 2.", "Ring finger on string 2 fret 2.", "String 6 is not played."]
    },
    "G": {
        name: "G Major",
        mood_id: "Megah & Gembira",
        mood_en: "Grand & Joyful",
        frets: [3, 2, 0, 0, 0, 3],
        fingers: [2, 1, null, null, null, 3],
        tips_id: ["Jari tengah di senar 6 fret 3.", "Jari telunjuk di senar 5 fret 2.", "Jari manis di senar 1 fret 3.", "Senar 2, 3, dan 4 dibunyikan terbuka."],
        tips_en: ["Middle finger on string 6 fret 3.", "Index finger on string 5 fret 2.", "Ring finger on string 1 fret 3.", "Strings 2, 3, and 4 are played open."]
    },
    "E": {
        name: "E Major",
        mood_id: "Kuat & Penuh Energi",
        mood_en: "Strong & Energetic",
        frets: [0, 2, 2, 1, 0, 0],
        fingers: [null, 2, 3, 1, null, null],
        tips_id: ["Jari tengah di senar 5 fret 2.", "Jari manis di senar 4 fret 2.", "Jari telunjuk di senar 3 fret 1.", "Bunyikan semua senar."],
        tips_en: ["Middle finger on string 5 fret 2.", "Ring finger on string 4 fret 2.", "Index finger on string 3 fret 1.", "Play all strings."]
    },
    "D": {
        name: "D Major",
        mood_id: "Ceria & Kemenangan",
        mood_en: "Bright & Triumphant",
        frets: ['x', 'x', 0, 2, 3, 2],
        fingers: [null, null, null, 1, 3, 2],
        tips_id: ["Jari telunjuk di senar 3 fret 2.", "Jari manis di senar 2 fret 3.", "Jari tengah di senar 1 fret 2.", "Senar 5 & 6 tidak dibunyikan."],
        tips_en: ["Index finger on string 3 fret 2.", "Ring finger on string 2 fret 3.", "Middle finger on string 1 fret 2.", "Strings 5 & 6 are not played."]
    },
    "F": {
        name: "F Major (Easy)",
        mood_id: "Tulus & Berani",
        mood_en: "Sincere & Bold",
        frets: ['x', 'x', 3, 2, 1, 1],
        fingers: [null, null, 3, 2, 1, 1],
        tips_id: ["Jari manis di senar 4 fret 3.", "Jari tengah di senar 3 fret 2.", "Jari telunjuk menekan senar 1 & 2 di fret 1 sekaligus.", "Senar 5 & 6 tidak dimainkan."],
        tips_en: ["Ring finger on string 4 fret 3.", "Middle finger on string 3 fret 2.", "Index finger presses strings 1 & 2 at fret 1 simultaneously.", "Strings 5 & 6 are not played."]
    },
    "B": {
        name: "B Major",
        mood_id: "Tegas & Siap Melangkah",
        mood_en: "Firm & Resolute",
        frets: ['x', 2, 4, 4, 4, 2],
        fingers: [null, 1, 2, 3, 4, 1],
        tips_id: ["Tekan senar 1 sampai 5 secara mendatar di fret 2 menggunakan jari telunjuk.", "Jari tengah, manis, dan kelingking menekan senar 4, 3, dan 2 di fret 4.", "Senar 6 tidak dimainkan."],
        tips_en: ["Bar strings 1 to 5 at fret 2 with your index finger.", "Middle, ring, and pinky fingers press strings 4, 3, and 2 at fret 4.", "String 6 is not played."]
    },
    "F#": {
        name: "F# Major",
        mood_id: "Tegas & Bercahaya",
        mood_en: "Bold & Luminous",
        frets: [2, 4, 4, 3, 2, 2],
        fingers: [1, 3, 4, 2, 1, 1],
        tips_id: ["Palang semua senar di fret 2 dengan telunjuk.", "Jari manis di senar 5 fret 4, kelingking di senar 4 fret 4, tengah di senar 3 fret 3.", "Mainkan semua senar."],
        tips_en: ["Bar all strings at fret 2 with index.", "Ring on string 5 fret 4, pinky on string 4 fret 4, middle on string 3 fret 3.", "Strum all strings."]
    },
    "Bb": {
        name: "Bb Major",
        mood_id: "Kaya & Penuh Nada",
        mood_en: "Rich & Full-toned",
        frets: ['x', 1, 3, 3, 3, 1],
        fingers: [null, 1, 2, 3, 4, 1],
        tips_id: ["Palang senar 1-5 di fret 1 dengan telunjuk.", "Tekan senar 4, 3, dan 2 di fret 3 dengan jari tengah, manis, dan kelingking.", "Senar 6 tidak dimainkan."],
        tips_en: ["Bar strings 1-5 at fret 1 with index.", "Press strings 4, 3, and 2 at fret 3 with middle, ring, and pinky.", "String 6 is not played."]
    },

    // ==========================================
    // 2. MINOR
    // ==========================================
    "Am": {
        name: "A Minor",
        mood_id: "Sedih & Melankolis",
        mood_en: "Sad & Melancholic",
        frets: ['x', 0, 2, 2, 1, 0],
        fingers: [null, null, 2, 3, 1, null],
        tips_id: ["Jari tengah di senar 4 fret 2.", "Jari manis di senar 3 fret 2.", "Jari telunjuk di senar 2 fret 1.", "Senar 6 tidak dibunyikan."],
        tips_en: ["Middle finger on string 4 fret 2.", "Ring finger on string 3 fret 2.", "Index finger on string 2 fret 1.", "String 6 is not played."]
    },
    "Em": {
        name: "E Minor",
        mood_id: "Misterius & Teduh",
        mood_en: "Mysterious & Peaceful",
        frets: [0, 2, 2, 0, 0, 0],
        fingers: [null, 1, 2, null, null, null],
        tips_id: ["Jari telunjuk di senar 5 fret 2.", "Jari tengah di senar 4 fret 2.", "Mainkan seluruh senar. Sangat mudah!"],
        tips_en: ["Index finger on string 5 fret 2.", "Middle finger on string 4 fret 2.", "Play all strings. Very easy!"]
    },
    "Dm": {
        name: "D Minor",
        mood_id: "Sunyi & Emosional",
        mood_en: "Quiet & Emotional",
        frets: ['x', 'x', 0, 2, 3, 1],
        fingers: [null, null, null, 2, 3, 1],
        tips_id: ["Jari tengah di senar 3 fret 2.", "Jari manis di senar 2 fret 3.", "Jari telunjuk di senar 1 fret 1.", "Senar 5 & 6 tidak dibunyikan."],
        tips_en: ["Middle finger on string 3 fret 2.", "Ring finger on string 2 fret 3.", "Index finger on string 1 fret 1.", "Strings 5 & 6 are not played."]
    },
    "Bm": {
        name: "B Minor",
        mood_id: "Melankolis & Emosional",
        mood_en: "Melancholic & Emotional",
        frets: ['x', 2, 4, 4, 3, 2],
        fingers: [null, 1, 3, 4, 2, 1],
        tips_id: ["Tekan senar 1 sampai 5 secara mendatar di fret 2 menggunakan jari telunjuk.", "Jari manis di senar 4 fret 4.", "Jari kelingking di senar 3 fret 4.", "Jari tengah di senar 2 fret 3.", "Senar 6 tidak dimainkan."],
        tips_en: ["Bar strings 1 to 5 at fret 2 with your index finger.", "Ring finger on string 4 fret 4.", "Pinky finger on string 3 fret 4.", "Middle finger on string 2 fret 3.", "String 6 is not played."]
    },
    "F#m": {
        name: "F# Minor",
        mood_id: "Sunyi & Mendalam",
        mood_en: "Somber & Profound",
        frets: [2, 4, 4, 2, 2, 2],
        fingers: [1, 3, 4, 1, 1, 1],
        tips_id: ["Tekan seluruh senar secara mendatar di fret 2 menggunakan jari telunjuk.", "Jari manis di senar 5 fret 4.", "Jari kelingking di senar 4 fret 4.", "Bunyikan semua senar."],
        tips_en: ["Bar all strings at fret 2 with your index finger.", "Ring finger on string 5 fret 4.", "Pinky finger on string 4 fret 4.", "Strum all strings."]
    },
    "C#m": {
        name: "C# Minor",
        mood_id: "Sendu & Dramatis",
        mood_en: "Dramatically Sad",
        frets: ['x', 4, 6, 6, 5, 4],
        fingers: [null, 1, 3, 4, 2, 1],
        tips_id: ["Tekan senar 1 sampai 5 secara mendatar di fret 4 menggunakan jari telunjuk.", "Jari manis di senar 4 fret 6.", "Jari kelingking di senar 3 fret 6.", "Jari tengah di senar 2 fret 5.", "Senar 6 tidak dimainkan."],
        tips_en: ["Bar strings 1 to 5 at fret 4 with your index finger.", "Ring finger on string 4 fret 6.", "Pinky finger on string 3 fret 6.", "Middle finger on string 2 fret 5.", "String 6 is not played."]
    },
    "Fm": {
        name: "F Minor",
        mood_id: "Gelap & Depresif",
        mood_en: "Dark & Gloomy",
        frets: [1, 3, 3, 1, 1, 1],
        fingers: [1, 3, 4, 1, 1, 1],
        tips_id: ["Tekan seluruh senar secara mendatar di fret 1 menggunakan jari telunjuk.", "Jari manis di senar 5 fret 3.", "Jari kelingking di senar 4 fret 3.", "Bunyikan semua senar."],
        tips_en: ["Bar all strings at fret 1 with your index finger.", "Ring finger on string 5 fret 3.", "Pinky finger on string 4 fret 3.", "Strum all strings."]
    },
    "Gm": {
        name: "G Minor",
        mood_id: "Murung & Khawatir",
        mood_en: "Melodramatic & Worried",
        frets: [3, 5, 5, 3, 3, 3],
        fingers: [1, 3, 4, 1, 1, 1],
        tips_id: ["Tekan seluruh senar secara mendatar di fret 3 menggunakan jari telunjuk.", "Jari manis di senar 5 fret 5.", "Jari kelingking di senar 4 fret 5.", "Bunyikan semua senar."],
        tips_en: ["Bar all strings at fret 3 with your index finger.", "Ring finger on string 5 fret 5.", "Pinky finger on string 4 fret 5.", "Strum all strings."]
    },
    "Cm": {
        name: "C Minor",
        mood_id: "Gelap & Mendalam",
        mood_en: "Dark & Deep",
        frets: ['x', 3, 5, 5, 4, 3],
        fingers: [null, 1, 3, 4, 2, 1],
        tips_id: ["Palang senar 1-5 di fret 3 dengan telunjuk.", "Jari manis di senar 4 fret 5, kelingking di senar 3 fret 5, jari tengah di senar 2 fret 4.", "Senar 6 tidak dibunyikan."],
        tips_en: ["Bar strings 1-5 at fret 3 with index.", "Ring on string 4 fret 5, pinky on string 3 fret 5, middle on string 2 fret 4.", "String 6 is not played."]
    },

    // ==========================================
    // 3. DOMINANT 7TH & EXTENDED 7TH
    // ==========================================
    "G7": {
        name: "G Dominant 7th",
        mood_id: "Menunggu Resolusi",
        mood_en: "Awaiting Resolution",
        frets: [3, 2, 0, 0, 0, 1],
        fingers: [3, 2, null, null, null, 1],
        tips_id: ["Jari manis di senar 6 fret 3.", "Jari tengah di senar 5 fret 2.", "Jari telunjuk di senar 1 fret 1.", "Senar 2, 3, dan 4 terbuka."],
        tips_en: ["Ring finger on string 6 fret 3.", "Middle finger on string 5 fret 2.", "Index finger on string 1 fret 1.", "Strings 2, 3, and 4 are open."]
    },
    "C7": {
        name: "C Dominant 7th",
        mood_id: "Bluesy & Asyik",
        mood_en: "Bluesy & Groovy",
        frets: ['x', 3, 2, 3, 1, 0],
        fingers: [null, 3, 2, 4, 1, null],
        tips_id: ["Jari manis di senar 5 fret 3.", "Jari tengah di senar 4 fret 2.", "Jari kelingking di senar 3 fret 3.", "Jari telunjuk di senar 2 fret 1."],
        tips_en: ["Ring finger on string 5 fret 3.", "Middle finger on string 4 fret 2.", "Pinky finger on string 3 fret 3.", "Index finger on string 2 fret 1."]
    },
    "D7": {
        name: "D Dominant 7th",
        mood_id: "Klasik & Santai",
        mood_en: "Classic & Relaxed",
        frets: ['x', 'x', 0, 2, 1, 2],
        fingers: [null, null, null, 2, 1, 3],
        tips_id: ["Jari tengah di senar 3 fret 2.", "Jari telunjuk di senar 2 fret 1.", "Jari manis di senar 1 fret 2."],
        tips_en: ["Middle finger on string 3 fret 2.", "Index finger on string 2 fret 1.", "Ring finger on string 1 fret 2."]
    },
    "A7": {
        name: "A Dominant 7th",
        mood_id: "Santai & Bluesy",
        mood_en: "Relaxed & Bluesy",
        frets: ['x', 0, 2, 0, 2, 0],
        fingers: [null, null, 1, null, 2, null],
        tips_id: ["Senar 6 tidak dibunyikan.", "Jari telunjuk di senar 4 fret 2.", "Jari tengah di senar 2 fret 2.", "Senar 5, 3, dan 1 dibunyikan terbuka."],
        tips_en: ["String 6 is not played.", "Index finger on string 4 fret 2.", "Middle finger on string 2 fret 2.", "Strings 5, 3, and 1 are played open."]
    },
    "E7": {
        name: "E Dominant 7th",
        mood_id: "Gugup & Blues Klasik",
        mood_en: "Tense & Classic Blues",
        frets: [0, 2, 0, 1, 0, 0],
        fingers: [null, 2, null, 1, null, null],
        tips_id: ["Jari tengah di senar 5 fret 2.", "Jari telunjuk di senar 3 fret 1.", "Senar 6, 4, 2, dan 1 dibunyikan terbuka.", "Mainkan semua senar."],
        tips_en: ["Middle finger on string 5 fret 2.", "Index finger on string 3 fret 1.", "Strings 6, 4, 2, and 1 are open.", "Strum all strings."]
    },
    "B7": {
        name: "B Dominant 7th",
        mood_id: "Dramatis & Megah",
        mood_en: "Dramatic & Grand",
        frets: ['x', 2, 1, 2, 0, 2],
        fingers: [null, 2, 1, 3, null, 4],
        tips_id: ["Jari tengah di senar 5 fret 2.", "Jari telunjuk di senar 4 fret 1.", "Jari manis di senar 3 fret 2.", "Jari kelingking di senar 1 fret 2.", "Senar 6 tidak dibunyikan."],
        tips_en: ["Middle finger on string 5 fret 2.", "Index finger on string 4 fret 1.", "Ring finger on string 3 fret 2.", "Pinky on string 1 fret 2.", "String 6 is not played."]
    },
    "Cmaj7": {
        name: "C Major 7th",
        mood_id: "Mimpi & Menenangkan",
        mood_en: "Dreamy & Soothing",
        frets: ['x', 3, 2, 0, 0, 0],
        fingers: [null, 3, 2, null, null, null],
        tips_id: ["Hanya 2 jari! Jari manis di senar 5 fret 3.", "Jari tengah di senar 4 fret 2.", "Senar 3, 2, dan 1 dibunyikan terbuka.", "Senar 6 tidak dimainkan."],
        tips_en: ["Only 2 fingers! Ring finger on string 5 fret 3.", "Middle finger on string 4 fret 2.", "Strings 3, 2, and 1 are open.", "String 6 is not played."]
    },
    "Fmaj7": {
        name: "F Major 7th",
        mood_id: "Anggun & Puitis",
        mood_en: "Graceful & Poetic",
        frets: ['x', 'x', 3, 2, 1, 0],
        fingers: [null, null, 3, 2, 1, null],
        tips_id: ["Jari manis di senar 4 fret 3.", "Jari tengah di senar 3 fret 2.", "Jari telunjuk di senar 2 fret 1.", "Senar 1 dibiarkan terbuka.", "Senar 5 & 6 tidak dimainkan."],
        tips_en: ["Ring finger on string 4 fret 3.", "Middle finger on string 3 fret 2.", "Index finger on string 2 fret 1.", "String 1 is open.", "Strings 5 & 6 are not played."]
    },
    "Gmaj7": {
        name: "G Major 7th",
        mood_id: "Teduh & Romantis",
        mood_en: "Serene & Romantic",
        frets: [3, 2, 0, 0, 0, 2],
        fingers: [2, 1, null, null, null, 3],
        tips_id: ["Jari tengah di senar 6 fret 3.", "Jari telunjuk di senar 5 fret 2.", "Jari manis di senar 1 fret 2.", "Senar 4, 3, dan 2 terbuka."],
        tips_en: ["Middle finger on string 6 fret 3.", "Index finger on string 5 fret 2.", "Ring finger on string 1 fret 2.", "Strings 4, 3, and 2 are open."]
    },
    "Amaj7": {
        name: "A Major 7th",
        mood_id: "Elegan & Mewah",
        mood_en: "Elegant & Luxurious",
        frets: ['x', 0, 2, 1, 2, 0],
        fingers: [null, null, 2, 1, 3, null],
        tips_id: ["Jari tengah di senar 4 fret 2.", "Jari telunjuk di senar 3 fret 1.", "Jari manis di senar 2 fret 2.", "Senar 5 & 1 terbuka, senar 6 tidak dimainkan."],
        tips_en: ["Middle finger on string 4 fret 2.", "Index finger on string 3 fret 1.", "Ring finger on string 2 fret 2.", "Strings 5 & 1 open, string 6 not played."]
    },
    "Am7": {
        name: "A Minor 7th",
        mood_id: "Hangat & Santai",
        mood_en: "Warm & Chill",
        frets: ['x', 0, 2, 0, 1, 0],
        fingers: [null, null, 2, null, 1, null],
        tips_id: ["Hanya butuh 2 jari!", "Jari tengah di senar 4 fret 2.", "Jari telunjuk di senar 2 fret 1.", "Senar 6 tidak dibunyikan."],
        tips_en: ["Only needs 2 fingers!", "Middle finger on string 4 fret 2.", "Index finger on string 2 fret 1.", "String 6 is not played."]
    },
    "Em7": {
        name: "E Minor 7th",
        mood_id: "Sejuk & Melayang",
        mood_en: "Airy & Floating",
        frets: [0, 2, 0, 0, 0, 0],
        fingers: [null, 1, null, null, null, null],
        tips_id: ["Hanya butuh 1 jari!", "Jari telunjuk di senar 5 fret 2.", "Semua senar lainnya dibunyikan terbuka.", "Sangat mudah dan terdengar sejuk."],
        tips_en: ["Only needs 1 finger!", "Index finger on string 5 fret 2.", "All other strings open.", "Very easy and sounds refreshing."]
    },
    "Dm7": {
        name: "D Minor 7th",
        mood_id: "Manis & Sendu",
        mood_en: "Sweet & Somber",
        frets: ['x', 'x', 0, 2, 1, 1],
        fingers: [null, null, null, 2, 1, 1],
        tips_id: ["Jari tengah di senar 3 fret 2.", "Jari telunjuk menekan senar 1 & 2 di fret 1 sekaligus.", "Senar 4 terbuka, senar 5 & 6 tidak dimainkan."],
        tips_en: ["Middle finger on string 3 fret 2.", "Index finger bars strings 1 & 2 at fret 1.", "String 4 open, strings 5 & 6 not played."]
    },
    "Bm7": {
        name: "B Minor 7th",
        mood_id: "Halus & Canggih",
        mood_en: "Smooth & Sophisticated",
        frets: ['x', 2, 4, 2, 3, 2],
        fingers: [null, 1, 3, 1, 2, 1],
        tips_id: ["Palang senar 1 sampai 5 di fret 2 dengan jari telunjuk.", "Jari manis di senar 4 fret 4.", "Jari tengah di senar 2 fret 3.", "Senar 6 tidak dibunyikan."],
        tips_en: ["Bar strings 1 to 5 at fret 2 with index finger.", "Ring finger on string 4 fret 4.", "Middle finger on string 2 fret 3.", "String 6 is not played."]
    },

    // ==========================================
    // 4. SUSPENDED (SUS2 & SUS4)
    // ==========================================
    "Asus2": {
        name: "A Suspended 2nd",
        mood_id: "Hening & Reflektif",
        mood_en: "Peaceful & Reflective",
        frets: ['x', 0, 2, 2, 0, 0],
        fingers: [null, null, 1, 2, null, null],
        tips_id: ["Hanya 2 jari!", "Jari telunjuk di senar 4 fret 2.", "Jari tengah di senar 3 fret 2.", "Senar 2 dan 1 dibiarkan terbuka."],
        tips_en: ["Only 2 fingers!", "Index finger on string 4 fret 2.", "Middle finger on string 3 fret 2.", "Strings 2 and 1 are left open."]
    },
    "Asus4": {
        name: "A Suspended 4th",
        mood_id: "Dinamis & Bersemangat",
        mood_en: "Dynamic & Spirited",
        frets: ['x', 0, 2, 2, 3, 0],
        fingers: [null, null, 1, 2, 4, null],
        tips_id: ["Bentuk A Major biasa, lalu majukan jari di senar 2 ke fret 3 (pakai kelingking).", "Senar 6 tidak dibunyikan."],
        tips_en: ["Form regular A Major, then move note on string 2 to fret 3 using pinky.", "String 6 is not played."]
    },
    "Dsus2": {
        name: "D Suspended 2nd",
        mood_id: "Terbuka & Mengalir",
        mood_en: "Open & Flowing",
        frets: ['x', 'x', 0, 2, 3, 0],
        fingers: [null, null, null, 1, 2, null],
        tips_id: ["Bentuk chord D biasa tetapi lepaskan jari tengah dari senar 1 (senar 1 terbuka).", "Senar 5 & 6 tidak dibunyikan."],
        tips_en: ["Form regular D chord but lift middle finger off string 1 (open string 1).", "Strings 5 & 6 are not played."]
    },
    "Dsus4": {
        name: "D Suspended 4th",
        mood_id: "Penasaran & Tertahan",
        mood_en: "Suspenseful & Curious",
        frets: ['x', 'x', 0, 2, 3, 3],
        fingers: [null, null, null, 1, 2, 4],
        tips_id: ["Bentuk chord D biasa, lalu letakkan jari kelingking di senar 1 fret 3.", "Senar 5 & 6 tidak dibunyikan."],
        tips_en: ["Form regular D chord, then place pinky on string 1 fret 3.", "Strings 5 & 6 are not played."]
    },
    "Gsus4": {
        name: "G Suspended 4th",
        mood_id: "Misterius & Menawan",
        mood_en: "Mysterious & Charming",
        frets: [3, 2, 0, 0, 1, 3],
        fingers: [3, 2, null, null, 1, 4],
        tips_id: ["Jari manis di senar 6 fret 3.", "Jari tengah di senar 5 fret 2.", "Jari telunjuk di senar 2 fret 1.", "Jari kelingking di senar 1 fret 3."],
        tips_en: ["Ring finger on string 6 fret 3.", "Middle finger on string 5 fret 2.", "Index finger on string 2 fret 1.", "Pinky on string 1 fret 3."]
    }
};

// Scales notes definitions
const SCALES_DB = {
    "c-major": ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
    "g-major": ['G', 'A', 'B', 'C', 'D', 'E', 'F#'],
    "a-minor": ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
    "e-minor": ['E', 'F#', 'G', 'A', 'B', 'C', 'D'],
    "c-pentatonic": ['C', 'D', 'E', 'G', 'A'],
    "a-pentatonic": ['A', 'C', 'D', 'E', 'G']
};

// Guitar strings base frequencies and notes (Standard Tuning)
// String 1 is high e, String 6 is low E
const GUITAR_STRINGS = [
    { num: 1, note: 'E', octave: 4, openFreq: 329.63 },
    { num: 2, note: 'B', octave: 3, openFreq: 246.94 },
    { num: 3, note: 'G', octave: 3, openFreq: 196.00 },
    { num: 4, note: 'D', octave: 3, openFreq: 146.83 },
    { num: 5, note: 'A', octave: 2, openFreq: 110.00 },
    { num: 6, note: 'E', octave: 2, openFreq: 82.41 }
];

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Songs Database
const SONGS_DB = [
    {
        id: "twinkle",
        title: "Twinkle Twinkle Little Star",
        artist: "Traditional Nursery Rhyme",
        bpm: 80,
        difficulty: "easy",
        chordsUsed: ["C", "F", "G"],
        lyrics: `
[C] Twinkle, twinkle, [F] little [C] star,
[F] How I [C] wonder [G] what you [C] are!
[C] Up a-[G] bove the [C] world so [G] high,
[C] Like a [G] diamond [C] in the [G] sky.
[C] Twinkle, twinkle, [F] little [C] star,
[F] How I [C] wonder [G] what you [C] are!
`
    },
    {
        id: "birthday",
        title: "Happy Birthday",
        artist: "Traditional",
        bpm: 90,
        difficulty: "easy",
        chordsUsed: ["G", "D", "C", "G7"],
        lyrics: `
Happy [G] Birthday to [D] you
Happy Birthday to [G] you
Happy [G7] Birthday dear [C] little guitarist,
Happy [G] Birthday [D] to [G] you.
`
    },
    {
        id: "ode-to-joy",
        title: "Ode To Joy",
        artist: "Ludwig van Beethoven",
        bpm: 100,
        difficulty: "medium",
        chordsUsed: ["G", "C", "D"],
        lyrics: `
[G] Joyful, joyful, we adore Thee,
[G] God of glory, [D] Lord of love;
[G] Hearts unfold like [C] flowers before Thee,
[D] Praising Thee, their [G] sun above.
[D] Melt the [G] clouds of [D] sin and [G] sadness;
[D] Drive the [G] dark of [C] doubt a-[D] way;
[G] Giver of im-[C] mortal gladness,
[D] Fill us with the [G] light of day!
`
    },
    {
        id: "gundul-pacul",
        title: "Gundul-Gundul Pacul",
        artist: "Folk Song from Central Java",
        bpm: 108,
        difficulty: "easy",
        chordsUsed: ["C", "F", "G"],
        lyrics: `
[C] Gundul-gundul [F] pacul-cul, [G] gembelengan
[C] Nyunggi-nyunggi [F] wakul-kul, [G] gembelengan
[C] Wakul ngglimpang [F] segane [G] dadi sak [C] latar
[C] Wakul ngglimpang [F] segane [G] dadi sak [C] latar

[C] Gundul-gundul [F] pacul-cul, [G] gembelengan
[C] Nyunggi-nyunggi [F] wakul-kul, [G] gembelengan
[C] Wakul ngglimpang [F] segane [G] dadi sak [C] latar
[C] Wakul ngglimpang [F] segane [G] dadi sak [C] latar
`
    },
    {
        id: "ampar-pisang",
        title: "Ampar-Ampar Pisang",
        artist: "Folk Song from South Kalimantan",
        bpm: 112,
        difficulty: "easy",
        chordsUsed: ["C", "F", "G"],
        lyrics: `
[C] Ampar-ampar [G] pisang, pisangku [C] balum masak
[F] Masak sa-[C] bigi di-[G] hurung bari-[C] bari
[F] Masak sa-[C] bigi di-[G] hurung bari-[C] bari

[C] Mangga lepak mangga [G] lepok, patah [C] kayu bengkok
[F] Bengkok di-[C] makan api, [G] apinya cancu-[C] lupan
[F] Bengkok di-[C] makan api, [G] apinya cancu-[C] lupan

[F] Nang mana batis [C] kutung, di-[G] kitip bida-[C] wang
[F] Nang mana batis [C] kutung, di-[G] kitip bida-[C] wang
`
    },
    {
        id: "rasa-sayange",
        title: "Rasa Sayange",
        artist: "Folk Song from Maluku",
        bpm: 100,
        difficulty: "easy",
        chordsUsed: ["C", "F", "G"],
        lyrics: `
[C] Rasa sayange, rasa [F] sayang sayan-[C] ge
[F] Eee, lihat dari [C] jauh rasa [G] sayang sayan-[C] ge
[C] Rasa sayange, rasa [F] sayang sayan-[C] ge
[F] Eee, lihat dari [C] jauh rasa [G] sayang sayan-[C] ge

[C] Kalau ada sumur di ladang,
[C] Boleh kita me-[G] numpang [C] mandi
[C] Kalau ada u-[F] murku panjang,
[C] Bolehlah kita ber-[G] jumpa [C] lagi

[C] Rasa sayange, rasa [F] sayang sayan-[C] ge
[F] Eee, lihat dari [C] jauh rasa [G] sayang sayan-[C] ge
[C] Rasa sayange, rasa [F] sayang sayan-[C] ge
[F] Eee, lihat dari [C] jauh rasa [G] sayang sayan-[C] ge
`
    }
];

// --- Audio Context Initializer ---
function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    return audioCtx;
}

// --- Synthesizer: Karplus-Strong Plucked String Synthesis ---
// Generates realistic acoustic guitar pluck buffer on the fly
function getPluckBuffer(ctx, frequency, duration = 2.0) {
    const cacheKey = `${frequency}_${duration}`;
    if (synthBufferCache[cacheKey]) {
        return synthBufferCache[cacheKey];
    }

    const sampleRate = ctx.sampleRate;
    const bufferLength = sampleRate * duration;
    const audioBuffer = ctx.createBuffer(1, bufferLength, sampleRate);
    const data = audioBuffer.getChannelData(0);

    // Period N in samples
    const N = Math.round(sampleRate / frequency);

    // Noise burst for plucking transient (fill first N samples with white noise)
    for (let i = 0; i < N; i++) {
        data[i] = Math.random() * 2 - 1;
    }

    // Decay factor (affects sustain). Low frequencies decay slower.
    // Scale decay slightly with frequency to make high strings decay faster
    const baseDecay = 0.995;
    const freqFactor = Math.min(0.002, 1.0 / frequency);
    const decay = baseDecay - (freqFactor * 0.5);

    // Karplus-Strong feedback loop with simple lowpass averaging filter
    for (let i = N; i < bufferLength; i++) {
        // Average current sample and previous sample, apply decay
        // Prevent array index out of bounds for index -1 (when i = N) which would cause NaN
        const prevVal = (i - N - 1 >= 0) ? data[i - N - 1] : data[N - 1];
        data[i] = decay * 0.5 * (data[i - N] + prevVal);
    }

    // Apply soft fadeout at the very end to prevent clicks
    const fadeLength = Math.round(sampleRate * 0.1);
    for (let i = 0; i < fadeLength; i++) {
        data[bufferLength - 1 - i] *= (i / fadeLength);
    }

    synthBufferCache[cacheKey] = audioBuffer;
    return audioBuffer;
}

// Play a plucked guitar frequency
function playGuitarTone(frequency, volume = 0.8) {
    const ctx = initAudio();
    const buffer = getPluckBuffer(ctx, frequency, 2.0);
    
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(volume, ctx.currentTime);
    // Soft volume decay
    gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.9);

    source.connect(gainNode);
    gainNode.connect(ctx.destination);
    
    source.start(ctx.currentTime);
}

// Strum a chord (strum direction: from low string to high string)
function playChordStrum(frets, arpeggiate = false, timeSpacing = 0.045) {
    const ctx = initAudio();
    const startTime = ctx.currentTime;
    
    // Guitar strings are ordered String 1 (index 0) to String 6 (index 5) in GUITAR_STRINGS.
    // In frets array: index 0 = String 6 (E2), index 5 = String 1 (E4).
    // Let's iterate from low string (String 6, index 0 of frets) to high string (String 1, index 5 of frets).
    let strumIndex = 0;
    
    for (let i = 0; i < 6; i++) {
        const fretVal = frets[i];
        if (fretVal === 'x') continue;
        
        // Find string base frequency
        const stringIndex = 5 - i; // map fret-index to GUITAR_STRINGS index
        const stringInfo = GUITAR_STRINGS[stringIndex];
        
        // Calculate played frequency: freq = baseFreq * 2^(fret/12)
        const noteFreq = stringInfo.openFreq * Math.pow(2, fretVal / 12);
        
        const delay = arpeggiate ? strumIndex * 0.25 : strumIndex * timeSpacing;
        strumIndex++;
        
        // Schedule pluck
        setTimeout(() => {
            playGuitarTone(noteFreq, 0.7);
        }, delay * 1000);
    }
}

// Map a note number on a string to actual pitch frequency
function getFretFrequency(stringNum, fret) {
    const string = GUITAR_STRINGS.find(s => s.num === stringNum);
    if (!string) return 0;
    return string.openFreq * Math.pow(2, fret / 12);
}

// Convert absolute MIDI note to string name & note details
function getNoteFromFrequency(frequency) {
    const n = Math.round(12 * Math.log2(frequency / 440) + 69);
    if (n < 0 || isNaN(n)) return null;
    
    const noteIndex = n % 12;
    const noteName = NOTE_NAMES[noteIndex];
    const octave = Math.floor(n / 12) - 1;
    
    // Expected frequency
    const expectedFreq = 440 * Math.pow(2, (n - 69) / 12);
    // Cents deviation: 1200 * log2(freq / expectedFreq)
    const cents = Math.round(1200 * Math.log2(frequency / expectedFreq));
    
    return {
        name: noteName,
        octave: octave,
        freq: expectedFreq,
        cents: cents,
        midi: n
    };
}


// ==========================================
// SPA VIEW SWITCHER & NAVIGATION
// ==========================================

const navLinks = document.querySelectorAll('.nav-link');
const appSections = document.querySelectorAll('.app-section');
const menuToggle = document.getElementById('menu-toggle');
const navMenu = document.getElementById('nav-menu');
const navLogo = document.getElementById('nav-logo');

function switchSection(targetId) {
    // Clean up current running components
    stopReferenceTones();
    stopMicTuner();
    stopMetronome();
    stopSongPlayback();

    // Toggle Active section
    appSections.forEach(section => {
        if (section.id === `section-${targetId}`) {
            section.classList.add('active');
        } else {
            section.classList.remove('active');
        }
    });

    // Toggle active nav link
    navLinks.forEach(link => {
        if (link.getAttribute('data-target') === targetId) {
            link.classList.add('active');
        } else {
            link.classList.remove('active');
        }
    });

    // Close mobile menu if open
    if (navMenu) navMenu.classList.remove('open');
    if (menuToggle) menuToggle.classList.remove('active');

    // Smooth scroll to top of section
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Component-specific initiators
    if (targetId === 'fretboard') {
        renderFretboard();
    } else if (targetId === 'chords') {
        renderChordLibrarySelectors();
    } else if (targetId === 'songs') {
        renderSongsGrid();
    } else if (targetId === 'metronome') {
        initMetronomeView();
    } else if (targetId === 'ear-training') {
        initEarTraining();
    }
}

// Navigation Event Listeners
navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();
        const target = link.getAttribute('data-target');
        switchSection(target);
        window.location.hash = target;
    });
});

if (navLogo) {
    navLogo.addEventListener('click', (e) => {
        e.preventDefault();
        switchSection('dashboard');
        window.location.hash = 'dashboard';
    });
}

// Mobile menu toggle
if (menuToggle && navMenu) {
    menuToggle.addEventListener('click', () => {
        navMenu.classList.toggle('open');
        menuToggle.classList.toggle('active');
    });
}

// Auto-navigate on load based on hash
window.addEventListener('DOMContentLoaded', () => {
    const hash = window.location.hash.substring(1);
    if (hash && document.getElementById(`section-${hash}`)) {
        switchSection(hash);
    } else {
        switchSection('dashboard');
    }
});


// ==========================================
// INTERACTIVE VIRTUAL FRETBOARD
// ==========================================

const guitarNeck = document.getElementById('guitar-neck');
const fretMarkersLabels = document.getElementById('fret-markers-labels');
const scaleSelect = document.getElementById('fretboard-scale-select');
const chordSelect = document.getElementById('fretboard-chord-select');
const btnStrum = document.getElementById('btn-fretboard-strum');
const btnArpeggiate = document.getElementById('btn-fretboard-arpeggiate');
const btnClear = document.getElementById('btn-fretboard-clear');
const btnDailyChallenge = document.getElementById('btn-daily-challenge');

// Render the 12 fretboard wires and 6 strings
function renderFretboard() {
    guitarNeck.innerHTML = '';
    fretMarkersLabels.innerHTML = '';

    const totalFrets = 12;

    // Render Fret wires
    for (let f = 0; f <= totalFrets; f++) {
        // Calculate dynamic spacing (frets get narrower as they approach bridge)
        // Approximate rule: dist_from_nut = scale * (1 - (1/2)^(f/12))
        // For visual, we use simple logarithmic or quadratic spacing for beautiful realism
        const leftPercent = f === 0 ? 0 : 7 + (f * 7.5) - (f * f * 0.15);
        
        if (f > 0) {
            const wire = document.createElement('div');
            wire.className = 'fret-wire';
            wire.style.left = `${leftPercent}%`;
            guitarNeck.appendChild(wire);
        }

        // Fret marker label below neck
        const label = document.createElement('div');
        label.className = 'fret-label-text';
        label.style.left = `${leftPercent}%`;
        label.innerText = f === 0 ? 'Open' : f;
        fretMarkersLabels.appendChild(label);

        // Guitar fretboard inlay dots (usually at 3, 5, 7, 9, 12)
        if (f === 3 || f === 5 || f === 7 || f === 9) {
            const dot = document.createElement('div');
            dot.className = 'guitar-fret-marker';
            // Position dot centered in the middle of fret spacing
            const prevLeft = 7 + ((f-1) * 7.5) - ((f-1) * (f-1) * 0.15);
            const midLeft = (prevLeft + leftPercent) / 2;
            dot.style.left = `${midLeft}%`;
            dot.style.top = '50%';
            guitarNeck.appendChild(dot);
        } else if (f === 12) {
            // Fret 12 has double dots
            const prevLeft = 7 + ((f-1) * 7.5) - ((f-1) * (f-1) * 0.15);
            const midLeft = (prevLeft + leftPercent) / 2;
            
            const dotTop = document.createElement('div');
            dotTop.className = 'guitar-fret-marker';
            dotTop.style.left = `${midLeft}%`;
            dotTop.style.top = '25%';
            guitarNeck.appendChild(dotTop);

            const dotBot = document.createElement('div');
            dotBot.className = 'guitar-fret-marker';
            dotBot.style.left = `${midLeft}%`;
            dotBot.style.top = '75%';
            guitarNeck.appendChild(dotBot);
        }
    }

    // Render Strings (String 6 is bottom, String 1 is top)
    GUITAR_STRINGS.forEach((string, strIdx) => {
        const topPercent = 10 + (strIdx * 16); // spacing string lines
        
        const strLine = document.createElement('div');
        strLine.className = 'string-line';
        strLine.style.top = `${topPercent}%`;
        // Thicker strings for lower pitches (String 6 is at the bottom/index 5, String 1 at the top/index 0)
        strLine.style.height = `${0.8 + strIdx * 0.5}px`;
        guitarNeck.appendChild(strLine);

        // Render Fret Note buttons on the string intersections
        for (let f = 0; f <= totalFrets; f++) {
            const leftPercent = f === 0 ? 3.5 : 7 + (f * 7.5) - (f * f * 0.15) - 3.75;
            
            const noteBtn = document.createElement('button');
            noteBtn.className = `fret-note-button ${f === 0 ? 'open-string' : ''}`;
            noteBtn.style.left = `${leftPercent}%`;
            noteBtn.style.top = `${topPercent}%`;
            
            // Note info
            const noteName = getNoteNameAtFret(string.note, f);
            noteBtn.innerText = noteName;
            noteBtn.setAttribute('data-string', string.num);
            noteBtn.setAttribute('data-fret', f);
            noteBtn.setAttribute('data-note', noteName);
            const stringLabel = currentLanguage === 'id' ? 'Senar' : 'String';
            noteBtn.title = `${stringLabel} ${string.num}, Fret ${f} (${noteName})`;

            noteBtn.addEventListener('click', () => {
                const freq = getFretFrequency(string.num, f);
                playGuitarTone(freq, 0.85);
                
                // Visual click trigger
                noteBtn.classList.add('clicked');
                setTimeout(() => noteBtn.classList.remove('clicked'), 300);
            });

            guitarNeck.appendChild(noteBtn);
        }
    });

    applyFretboardHighlights();
}

// Get Note Name at Fret (helper)
function getNoteNameAtFret(openNote, fret) {
    const openIdx = NOTE_NAMES.indexOf(openNote);
    const fretIdx = (openIdx + fret) % 12;
    return NOTE_NAMES[fretIdx];
}

// Highlight Fretboard based on Selectors
function applyFretboardHighlights() {
    const scaleVal = scaleSelect.value;
    const chordVal = chordSelect.value;
    const noteButtons = document.querySelectorAll('.fret-note-button');

    // Remove all highlights first
    noteButtons.forEach(btn => {
        btn.classList.remove('highlighted-scale', 'highlighted-chord', 'highlighted-root');
    });

    const scaleNotes = SCALES_DB[scaleVal] || [];
    const chordObj = CHORDS_DB[chordVal];

    noteButtons.forEach(btn => {
        const stringNum = parseInt(btn.getAttribute('data-string'));
        const fret = parseInt(btn.getAttribute('data-fret'));
        const note = btn.getAttribute('data-note');

        // Check if chord has a finger on this fret for this string
        if (chordObj) {
            const fretMapIndex = 6 - stringNum; // Map string 6-1 to array 0-5
            const chordFret = chordObj.frets[fretMapIndex];
            
            if (chordFret !== 'x' && chordFret === fret) {
                // Determine if root note of the chord (e.g. C, A, F#, Bb)
                const rootMatch = chordVal.match(/^[A-G][#b]?/);
                const rootNote = rootMatch ? rootMatch[0] : "";
                const isRoot = (note === rootNote);
                if (isRoot) {
                    btn.classList.add('highlighted-root');
                } else {
                    btn.classList.add('highlighted-chord');
                }
            }
        } 
        
        // Highlight scale notes (if no chord is active)
        if (!chordObj && scaleNotes.length > 0) {
            if (scaleNotes.includes(note)) {
                // Highlight roots in scale
                const rootNote = scaleVal.split('-')[0].toUpperCase();
                if (note === rootNote) {
                    btn.classList.add('highlighted-root');
                } else {
                    btn.classList.add('highlighted-scale');
                }
            }
        }
    });
}

// Fretboard Event Listeners
if (scaleSelect) {
    scaleSelect.addEventListener('change', () => {
        // Turn off chord highlighter when scale is selected to avoid overlap confusion
        if (scaleSelect.value !== 'none' && chordSelect) {
            chordSelect.value = 'none';
        }
        applyFretboardHighlights();
    });
}

if (chordSelect) {
    chordSelect.addEventListener('change', () => {
        // Turn off scale highlighter when chord is selected
        if (chordSelect.value !== 'none' && scaleSelect) {
            scaleSelect.value = 'none';
        }
        applyFretboardHighlights();
    });
}

// Strum chord button
if (btnStrum) {
    btnStrum.addEventListener('click', () => {
        const chordVal = chordSelect ? chordSelect.value : 'none';
        if (chordVal !== 'none' && CHORDS_DB[chordVal]) {
            playChordStrum(CHORDS_DB[chordVal].frets, false);
        } else {
            // Play an open standard tuning strum
            playChordStrum([0, 0, 0, 0, 0, 0], false);
        }
    });
}

// Arpeggiate chord button
if (btnArpeggiate) {
    btnArpeggiate.addEventListener('click', () => {
        const chordVal = chordSelect ? chordSelect.value : 'none';
        if (chordVal !== 'none' && CHORDS_DB[chordVal]) {
            playChordStrum(CHORDS_DB[chordVal].frets, true);
        } else {
            // Play open arpeggio
            playChordStrum([0, 0, 0, 0, 0, 0], true);
        }
    });
}

if (btnClear) {
    btnClear.addEventListener('click', () => {
        if (scaleSelect) scaleSelect.value = 'none';
        if (chordSelect) chordSelect.value = 'none';
        applyFretboardHighlights();
    });
}

// Daily challenge button trigger (safe null check)
if (btnDailyChallenge) {
    btnDailyChallenge.addEventListener('click', () => {
        chordSelect.value = 'D';
        scaleSelect.value = 'none';
        applyFretboardHighlights();
        playChordStrum(CHORDS_DB['D'].frets, false);
    });
}


// ==========================================
// CHORD LIBRARY
// ==========================================

const chordMajorGrid = document.getElementById('chord-major-buttons');
const chordMinorGrid = document.getElementById('chord-minor-buttons');
const chord7thGrid = document.getElementById('chord-7th-buttons');
const chordOtherGrid = document.getElementById('chord-other-buttons');
const chordPlaceholderMsg = document.getElementById('chord-placeholder-message');
const chordDisplayContent = document.getElementById('chord-display-content');

const chordTitleDisplay = document.getElementById('chord-title-display');
const chordMoodBadge = document.getElementById('chord-mood-badge');
const chordTipsList = document.getElementById('chord-tips-list');
const chordSvg = document.getElementById('chord-svg');

const btnPlayChordStrum = document.getElementById('btn-play-chord-strum');
const btnPlayChordArpeggio = document.getElementById('btn-play-chord-arpeggio');
const btnChordSendToFretboard = document.getElementById('btn-chord-send-to-fretboard');

let currentLibraryChord = null;

function renderChordLibrarySelectors() {
    chordMajorGrid.innerHTML = '';
    chordMinorGrid.innerHTML = '';
    if (chord7thGrid) chord7thGrid.innerHTML = '';
    chordOtherGrid.innerHTML = '';

    Object.keys(CHORDS_DB).forEach(chordKey => {
        const chord = CHORDS_DB[chordKey];
        const btn = document.createElement('button');
        btn.className = 'chord-btn';
        btn.innerText = chordKey;
        btn.title = chord.name;
        
        btn.addEventListener('click', () => {
            // Toggle active styling
            document.querySelectorAll('.chord-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            showChordDetails(chordKey);
        });

        if (chordKey.includes('7')) {
            if (chord7thGrid) {
                chord7thGrid.appendChild(btn);
            } else {
                chordOtherGrid.appendChild(btn);
            }
        } else if (chordKey.includes('sus') || chordKey.includes('dim') || chordKey.includes('aug')) {
            chordOtherGrid.appendChild(btn);
        } else if (chordKey.endsWith('m')) {
            chordMinorGrid.appendChild(btn);
        } else {
            chordMajorGrid.appendChild(btn);
        }
    });
}

function showChordDetails(chordKey) {
    const chord = CHORDS_DB[chordKey];
    if (!chord) return;
    
    currentLibraryChord = chordKey;

    // Show panel content
    chordPlaceholderMsg.classList.add('hidden');
    chordDisplayContent.classList.remove('hidden');

    // Set Text
    chordTitleDisplay.innerText = chord.name;
    chordMoodBadge.innerText = currentLanguage === 'id' ? chord.mood_id : chord.mood_en;
    
    // Tips
    chordTipsList.innerHTML = '';
    const tipsList = currentLanguage === 'id' ? chord.tips_id : chord.tips_en;
    tipsList.forEach(tip => {
        const li = document.createElement('li');
        li.innerText = tip;
        chordTipsList.appendChild(li);
    });

    // Draw SVG Chord Diagram
    drawChordDiagram(chord);
}

// Draw dynamic SVG Chord Diagram
function drawChordDiagram(chord, targetSvg = null) {
    const svgElem = targetSvg || chordSvg;
    if (!svgElem) return;
    svgElem.innerHTML = ''; // Clear SVG
    
    const width = 200;
    const height = 240;
    const margin = 25;
    
    // Guitar diagrams standard setup: 6 vertical lines (strings), 5 horizontal (frets)
    const stringsCount = 6;
    const fretsCount = 5;
    
    const startX = margin + 15;
    const spacingX = (width - margin * 2 - 30) / (stringsCount - 1); // space between strings
    const startY = margin + 30;
    const spacingY = (height - margin * 2 - 50) / fretsCount; // space between frets
    
    // Check if the chord is played higher up the neck
    // Find min non-zero fret
    let minFret = 99;
    let maxFret = 0;
    chord.frets.forEach(f => {
        if (f !== 'x' && f > 0) {
            if (f < minFret) minFret = f;
            if (f > maxFret) maxFret = f;
        }
    });
    
    let startingFret = 1;
    // If chord notes are high up, shift diagram
    if (maxFret > 4) {
        startingFret = minFret;
    }
    
    // Draw Nut (thicker line if starting at Fret 1)
    const nut = document.createElementNS("http://www.w3.org/2000/svg", "line");
    nut.setAttribute("x1", startX);
    nut.setAttribute("y1", startY);
    nut.setAttribute("x2", startX + spacingX * (stringsCount - 1));
    nut.setAttribute("y2", startY);
    nut.setAttribute("stroke", "#5A3428");
    nut.setAttribute("stroke-width", startingFret === 1 ? "6" : "2");
    svgElem.appendChild(nut);

    // Draw Fret Number Label if not starting at Fret 1
    if (startingFret > 1) {
        const fretNumText = document.createElementNS("http://www.w3.org/2000/svg", "text");
        fretNumText.setAttribute("x", startX - 18);
        fretNumText.setAttribute("y", startY + spacingY/2 + 5);
        fretNumText.setAttribute("font-family", "DM Sans, sans-serif");
        fretNumText.setAttribute("font-size", "12px");
        fretNumText.setAttribute("fill", "#E8752F");
        fretNumText.setAttribute("font-weight", "bold");
        fretNumText.textContent = `${startingFret}fr`;
        svgElem.appendChild(fretNumText);
    }
    
    // Draw horizontal frets
    for (let f = 1; f <= fretsCount; f++) {
        const y = startY + f * spacingY;
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", startX);
        line.setAttribute("y1", y);
        line.setAttribute("x2", startX + spacingX * (stringsCount - 1));
        line.setAttribute("y2", y);
        line.setAttribute("stroke", "#bbb");
        line.setAttribute("stroke-width", "2");
        svgElem.appendChild(line);
    }
    
    // Draw vertical strings
    for (let s = 0; s < stringsCount; s++) {
        const x = startX + s * spacingX;
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", x);
        line.setAttribute("y1", startY);
        line.setAttribute("x2", x);
        line.setAttribute("y2", startY + spacingY * fretsCount);
        // Vary string thickness
        line.setAttribute("stroke", "#292522");
        line.setAttribute("stroke-width", `${1 + (stringsCount - 1 - s) * 0.4}`);
        svgElem.appendChild(line);
    }
    
    // Draw Fretted dots, fingers, and open/muted string labels
    // Chord frets order in DB: index 0 = String 6, index 5 = String 1
    for (let i = 0; i < chord.frets.length; i++) {
        const fret = chord.frets[i];
        const finger = chord.fingers[i];
        const stringIdx = i; // 0 = String 6, 5 = String 1
        
        // Horizontal spacing matches string index
        const x = startX + stringIdx * spacingX;
        
        if (fret === 'x') {
            // Muted string 'X' above nut
            const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
            text.setAttribute("x", x - 5);
            text.setAttribute("y", startY - 10);
            text.setAttribute("font-family", "DM Sans, sans-serif");
            text.setAttribute("font-size", "14px");
            text.setAttribute("fill", "#F0371B");
            text.setAttribute("font-weight", "bold");
            text.textContent = "X";
            svgElem.appendChild(text);
        } else if (fret === 0) {
            // Open string 'O' above nut
            const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
            text.setAttribute("x", x - 5);
            text.setAttribute("y", startY - 10);
            text.setAttribute("font-family", "DM Sans, sans-serif");
            text.setAttribute("font-size", "14px");
            text.setAttribute("fill", "#879477");
            text.setAttribute("font-weight", "bold");
            text.textContent = "O";
            svgElem.appendChild(text);
        } else {
            // Played note (Circle on fret spacing)
            const fretRelative = fret - startingFret + 1;
            const y = startY + (fretRelative - 0.5) * spacingY;
            
            // Fret dot circle
            const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            circle.setAttribute("cx", x);
            circle.setAttribute("cy", y);
            circle.setAttribute("r", "10");
            circle.setAttribute("fill", "#E8752F");
            circle.setAttribute("stroke", "#5A3428");
            circle.setAttribute("stroke-width", "2");
            svgElem.appendChild(circle);
            
            // Finger label inside circle
            if (finger) {
                const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
                text.setAttribute("x", x - 4);
                text.setAttribute("y", y + 4);
                text.setAttribute("font-family", "DM Sans, sans-serif");
                text.setAttribute("font-size", "11px");
                text.setAttribute("fill", "white");
                text.setAttribute("font-weight", "bold");
                text.textContent = finger;
                svgElem.appendChild(text);
            }
        }
    }
}

// Chord library triggers
if (btnPlayChordStrum) {
    btnPlayChordStrum.addEventListener('click', () => {
        if (currentLibraryChord && CHORDS_DB[currentLibraryChord]) {
            playChordStrum(CHORDS_DB[currentLibraryChord].frets, false);
        }
    });
}

if (btnPlayChordArpeggio) {
    btnPlayChordArpeggio.addEventListener('click', () => {
        if (currentLibraryChord && CHORDS_DB[currentLibraryChord]) {
            playChordStrum(CHORDS_DB[currentLibraryChord].frets, true);
        }
    });
}

if (btnChordSendToFretboard) {
    btnChordSendToFretboard.addEventListener('click', () => {
        if (currentLibraryChord) {
            switchSection('fretboard');
            if (chordSelect) chordSelect.value = currentLibraryChord;
            if (scaleSelect) scaleSelect.value = 'none';
            renderFretboard();
        }
    });
}


// ==========================================
// PLAYFUL GUITAR TUNER
// ==========================================

const tunerNeedle = document.getElementById('tuner-needle');
const tunerDetectedNote = document.getElementById('tuner-detected-note');
const tunerStatus = document.getElementById('tuner-status');
const tunerFrequency = document.getElementById('tuner-frequency');
const tunerCents = document.getElementById('tuner-cents');
const btnTunerMicToggle = document.getElementById('btn-tuner-mic-toggle');
const btnTunerStopSound = document.getElementById('btn-tuner-stop-sound');
const pegButtons = document.querySelectorAll('.peg-button');

// Stop Reference tone sound
function stopReferenceTones() {
    if (activeRefSource) {
        try {
            activeRefSource.stop();
        } catch(e) {}
        activeRefSource = null;
    }
    pegButtons.forEach(btn => btn.classList.remove('active'));
}

// Play manual reference sound in loop (simulating a realistic guitar pluck repeating)
pegButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const note = btn.getAttribute('data-note');
        const freq = parseFloat(btn.getAttribute('data-freq'));
        
        initAudio();
        
        // If already active on this note, stop it
        if (btn.classList.contains('active')) {
            stopReferenceTones();
            return;
        }
        
        stopReferenceTones();
        btn.classList.add('active');

        // Play the realistic guitar tone immediately
        playGuitarTone(freq, 0.95);

        // Setup a repeating interval to pluck the string again every 2.2 seconds
        const intervalId = setInterval(() => {
            playGuitarTone(freq, 0.95);
        }, 2200);
        
        activeRefSource = {
            stop: () => {
                clearInterval(intervalId);
            }
        };
    });
});

if (btnTunerStopSound) {
    btnTunerStopSound.addEventListener('click', stopReferenceTones);
}

// Stop Microphone tuner pitch detector
function stopMicTuner() {
    micTunerActive = false;
    tunerInTuneSoundPlayed = false;
    smoothedCents = 0;
    
    // Reset tuner stability and lock state
    stableNoteName = "";
    noteSwitchCounter = 0;
    inTuneLockActive = false;
    inTuneLockEndTime = 0;
    inTuneLockNote = "";

    btnTunerMicToggle.innerText = TRANSLATIONS[currentLanguage].tuner_btn_mic_start;
    btnTunerMicToggle.classList.remove('btn-secondary');
    btnTunerMicToggle.classList.add('btn-primary');
    
    tunerStatus.innerText = TRANSLATIONS[currentLanguage].tuner_status_start;
    tunerStatus.className = "tuner-status";
    tunerDetectedNote.innerText = "--";
    tunerFrequency.innerText = "0.00 Hz";
    tunerCents.innerText = "0 cents";
    tunerNeedle.style.transform = "rotate(0deg)";

    if (micIntervalId) {
        clearInterval(micIntervalId);
        micIntervalId = null;
    }
    if (micStream) {
        micStream.getTracks().forEach(track => track.stop());
        micStream = null;
    }
    if (micSource) {
        micSource.disconnect();
        micSource = null;
    }
}

// Synthesize a pleasant chime ding when a string is in-tune
function playTunerInTuneSound() {
    const ctx = initAudio();
    const now = ctx.currentTime;
    
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    
    osc.type = 'sine';
    // Pleasant C6 chime note (1046.50 Hz)
    osc.frequency.setValueAtTime(1046.50, now);
    
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(0.12, now + 0.05); // attack
    gainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.45); // decay
    
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    
    osc.start(now);
    osc.stop(now + 0.55);
}

// Start real-time microphone tuner
async function startMicTuner() {
    initAudio();
    stopReferenceTones();

    try {
        // Request raw, unfiltered audio stream (crucial for detecting guitar instrument frequencies)
        micStream = await navigator.mediaDevices.getUserMedia({ 
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false
            }, 
            video: false 
        });
        
        const ctx = audioCtx;
        micSource = ctx.createMediaStreamSource(micStream);
        
        // Add a Biquad lowpass filter to remove room noise and high-frequency harmonics (keeps pitch detection highly stable)
        const tunerFilter = ctx.createBiquadFilter();
        tunerFilter.type = 'lowpass';
        tunerFilter.frequency.setValueAtTime(400, ctx.currentTime); // Cutoff above High E string (~330Hz)
        
        micAnalyser = ctx.createAnalyser();
        micAnalyser.fftSize = 2048; // enough resolution for guitar frequencies
        
        micSource.connect(tunerFilter);
        tunerFilter.connect(micAnalyser);
        
        micTunerActive = true;
        btnTunerMicToggle.innerText = TRANSLATIONS[currentLanguage].tuner_btn_mic_stop;
        btnTunerMicToggle.classList.remove('btn-primary');
        btnTunerMicToggle.classList.add('btn-secondary');
        tunerStatus.innerText = TRANSLATIONS[currentLanguage].tuner_status_listening;

        const bufferLength = micAnalyser.fftSize;
        const dataBuffer = new Float32Array(bufferLength);

        // Reset state variables at start of tuning session
        smoothedCents = 0;
        tunerInTuneSoundPlayed = false;
        stableNoteName = "";
        noteSwitchCounter = 0;
        inTuneLockActive = false;
        inTuneLockEndTime = 0;
        inTuneLockNote = "";

        // Run correlation checking 20 times per second
        micIntervalId = setInterval(() => {
            micAnalyser.getFloatTimeDomainData(dataBuffer);
            const pitch = autoCorrelate(dataBuffer, ctx.sampleRate);
            
            const nowTime = Date.now();
            const isCurrentlyLocked = inTuneLockActive && (nowTime < inTuneLockEndTime);

            if (pitch !== -1 && pitch > 50 && pitch < 400) { // guitar frequency range
                const noteInfo = getNoteFromFrequency(pitch);
                if (noteInfo) {
                    // Debounce / note stabilization:
                    // Only switch the displayed note if it has been detected consistently for 3 consecutive updates (150ms).
                    if (noteInfo.name === stableNoteName) {
                        noteSwitchCounter = 0;
                    } else {
                        noteSwitchCounter++;
                        if (noteSwitchCounter >= 3) {
                            stableNoteName = noteInfo.name;
                            noteSwitchCounter = 0;
                            
                            // Break the lock immediately if the user clearly switches to a completely different note string
                            if (inTuneLockActive && stableNoteName !== inTuneLockNote) {
                                inTuneLockActive = false;
                            }
                        }
                    }

                    // Re-evaluate lock status (in case lock was just disabled)
                    const activeLock = inTuneLockActive && (nowTime < inTuneLockEndTime);

                    if (activeLock) {
                        // Keep visual locked to in-tune note and indicators
                        tunerDetectedNote.innerText = inTuneLockNote;
                        tunerFrequency.innerText = `${noteInfo.freq.toFixed(2)} Hz`; // Show target frequency
                        tunerCents.innerText = "0 cents";
                        tunerNeedle.style.transform = "rotate(0deg)";
                        tunerStatus.innerText = "✅ " + TRANSLATIONS[currentLanguage].tuner_status_intune;
                        tunerStatus.className = "tuner-status in-tune";
                    } else {
                        inTuneLockActive = false; // reset in case it expired

                        // Normal update
                        tunerDetectedNote.innerText = stableNoteName || noteInfo.name;
                        tunerFrequency.innerText = `${pitch.toFixed(2)} Hz`;
                        tunerCents.innerText = `${noteInfo.cents > 0 ? '+' : ''}${noteInfo.cents} cents`;
                        
                        // Apply exponential smoothing to needle
                        smoothedCents = 0.15 * noteInfo.cents + 0.85 * smoothedCents;
                        let displayCents = smoothedCents;
                        if (Math.abs(noteInfo.cents) <= 4) {
                            displayCents = 0;
                        }
                        
                        // Rotate needle between -50deg and +50deg
                        const rotation = Math.max(-50, Math.min(50, displayCents));
                        tunerNeedle.style.transform = `rotate(${rotation}deg)`;
                        
                        // Status styling
                        if (Math.abs(noteInfo.cents) <= 4) {
                            tunerStatus.innerText = "✅ " + TRANSLATIONS[currentLanguage].tuner_status_intune;
                            tunerStatus.className = "tuner-status in-tune";
                            
                            // Play a pleasant chime sound once when in tune
                            if (!tunerInTuneSoundPlayed) {
                                playTunerInTuneSound();
                                tunerInTuneSoundPlayed = true;
                            }

                            // Activate lock
                            inTuneLockActive = true;
                            inTuneLockEndTime = nowTime + 1500; // Lock for 1.5 seconds
                            inTuneLockNote = stableNoteName || noteInfo.name;
                        } else {
                            tunerInTuneSoundPlayed = false; // Reset play state when out of tune
                            if (noteInfo.cents < 0) {
                                tunerStatus.innerText = TRANSLATIONS[currentLanguage].tuner_status_flat;
                                tunerStatus.className = "tuner-status flat";
                            } else {
                                tunerStatus.innerText = TRANSLATIONS[currentLanguage].tuner_status_sharp;
                                tunerStatus.className = "tuner-status sharp";
                            }
                        }
                    }
                }
            } else {
                // Pitch is -1 (weak signal or silence)
                if (isCurrentlyLocked) {
                    // Keep visual locked to in-tune note and indicators during silence
                    tunerDetectedNote.innerText = inTuneLockNote;
                    tunerCents.innerText = "0 cents";
                    tunerNeedle.style.transform = "rotate(0deg)";
                    tunerStatus.innerText = "✅ " + TRANSLATIONS[currentLanguage].tuner_status_intune;
                    tunerStatus.className = "tuner-status in-tune";
                } else {
                    inTuneLockActive = false;
                    // Let needle return slowly to center rather than jumping back instantly
                    smoothedCents = 0.85 * smoothedCents;
                    tunerNeedle.style.transform = `rotate(${Math.max(-50, Math.min(50, smoothedCents))}deg)`;
                    tunerStatus.innerText = TRANSLATIONS[currentLanguage].tuner_status_listening;
                    tunerStatus.className = "tuner-status";
                }
            }
        }, 50);

    } catch (err) {
        console.error("Microphone access denied or error:", err);
        alert(currentLanguage === 'id' 
            ? "Gagal mengakses mikrofon. Harap berikan izin akses mikrofon di browser Anda." 
            : "Failed to access microphone. Please grant microphone access in your browser.");
        stopMicTuner();
    }
}

// Autocorrelation Pitch Detection Algorithm
// Excellent time-domain pitch extraction method
function autoCorrelate(buffer, sampleRate) {
    const SIZE = buffer.length;
    let rms = 0;

    for (let i = 0; i < SIZE; i++) {
        let val = buffer[i];
        rms += val * val;
    }
    rms = Math.sqrt(rms / SIZE);
    // Increase threshold from 0.004 to 0.008 to filter out low-energy room background noise
    if (rms < 0.008) {
        return -1; // signal is too weak
    }

    // Do NOT slice/trim the buffer. Slicing decreases buffer size and prevents detection of low frequencies (like Low E2 @ 82.4Hz)
    const newSize = SIZE;

    // Compute sum of products (autocorrelation)
    const c = new Float32Array(newSize);
    for (let i = 0; i < newSize; i++) {
        for (let j = 0; j < newSize - i; j++) {
            c[i] = c[i] + buffer[j] * buffer[j + i];
        }
    }

    // Find first zero crossing
    let d = 0;
    while (c[d] > 0) {
        d++;
        if (d >= newSize) return -1;
    }
    
    // Find the peak after the zero crossing.
    // We normalize the peak search by dividing by the overlap length (newSize - i)
    // to prevent biasing towards shorter lags (higher frequencies) and support low E2.
    let maxval = -1;
    let maxpos = -1;
    for (let i = d; i < newSize; i++) {
        const normVal = c[i] / (newSize - i);
        if (normVal > maxval) {
            maxval = normVal;
            maxpos = i;
        }
    }
    
    let T0 = maxpos;
    if (T0 === -1) return -1;

    // Confidence metric: compensated for overlap decay
    // For a perfect periodic wave, confidence will be close to 1.0 even at large lags
    const confidence = (c[T0] / c[0]) * (newSize / (newSize - T0));
    if (confidence < 0.70) { // 0.70 is an excellent threshold for low E string detection and noise rejection
        return -1; // Sinyal terlalu acak / bising
    }
    
    // Interpolation for fractional sample accuracy
    let x1 = c[T0 - 1];
    let x2 = c[T0];
    let x3 = c[T0 + 1];
    let a = (x1 + x3 - 2 * x2) / 2;
    let b = (x3 - x1) / 2;
    if (a) T0 = T0 - b / (2 * a);
    
    return sampleRate / T0;
}

if (btnTunerMicToggle) {
    btnTunerMicToggle.addEventListener('click', () => {
        if (micTunerActive) {
            stopMicTuner();
        } else {
            startMicTuner();
        }
    });
}


// ==========================================
// PLAY-ALONG SONGS SYSTEM
// ==========================================

const songsGrid = document.getElementById('songs-grid');
const songSearchInput = document.getElementById('song-search-input');
const songListContainer = document.getElementById('songs-list-container');
const songPlayerContainer = document.getElementById('song-player-container');

const playerSongTitle = document.getElementById('player-song-title');
const playerSongArtist = document.getElementById('player-song-artist');
const songCurrentBpm = document.getElementById('song-current-bpm');
const songTempoSlider = document.getElementById('song-tempo-slider');
const songTempoDisplayVal = document.getElementById('song-tempo-display-val');

const btnSongPlayPause = document.getElementById('btn-song-play-pause');
const btnSongRestart = document.getElementById('btn-song-restart');
const btnSongBack = document.getElementById('btn-song-back');
const btnSongToggleMetronome = document.getElementById('btn-song-toggle-metronome');

const songScroller = document.getElementById('song-scroller');
const songSheetWrapper = document.getElementById('song-sheet-wrapper');
const songChordHelpList = document.getElementById('song-chord-help-list');

let activeSongObj = null;
let songPlaybackInterval = null;
let songCurrentLineIdx = 0;
let songPlaying = false;
let songMetronomeSound = false;

// Metronome sound variables for playalong
let songMetronomeNextTime = 0;
let songMetronomeBeatCount = 0;

function renderSongsGrid() {
    songsGrid.innerHTML = '';
    const query = songSearchInput.value.toLowerCase();

    const filtered = SONGS_DB.filter(song => 
        song.title.toLowerCase().includes(query) || 
        song.artist.toLowerCase().includes(query)
    );

    filtered.forEach(song => {
        const card = document.createElement('div');
        card.className = 'song-card';
        
        // Level styling tag
        const diffClass = song.difficulty === 'easy' ? 'tag-easy' : 'tag-medium';
        let diffText = "";
        if (currentLanguage === 'id') {
            diffText = song.difficulty === 'easy' ? 'Pemula' : 'Menengah';
        } else {
            diffText = song.difficulty === 'easy' ? 'Beginner' : 'Intermediate';
        }

        const chordLabel = currentLanguage === 'id' ? 'Chord' : (song.chordsUsed.length > 1 ? 'Chords' : 'Chord');

        card.innerHTML = `
            <div class="song-title-group">
                <h3>${song.title}</h3>
                <p class="artist-subtitle">${song.artist}</p>
            </div>
            <div class="song-meta-tags">
                <span class="song-tag ${diffClass}">${diffText}</span>
                <span class="song-tag tag-chords">${song.chordsUsed.length} ${chordLabel}</span>
                <span class="song-tag" style="border-color: #879477; background: #f7faf5; color: #5a6b4a;">${song.bpm} BPM</span>
            </div>
        `;

        card.addEventListener('click', () => {
            loadSongPlayer(song);
        });

        songsGrid.appendChild(card);
    });
}

function loadSongPlayer(song) {
    activeSongObj = song;
    songPlaying = false;
    songCurrentLineIdx = 0;
    
    // Switch UI panels
    songListContainer.classList.add('hidden');
    songPlayerContainer.classList.remove('hidden');

    playerSongTitle.innerText = song.title;
    playerSongArtist.innerText = song.artist;
    
    // Set tempo controls
    songTempoSlider.value = song.bpm;
    songTempoDisplayVal.innerText = song.bpm;
    songCurrentBpm.innerText = song.bpm;

    btnSongPlayPause.innerText = TRANSLATIONS[currentLanguage].songs_btn_play;
    btnSongPlayPause.className = "btn btn-primary";

    // Setup Chord Helper guides at bottom of sheet
    songChordHelpList.innerHTML = '';
    song.chordsUsed.forEach(chordKey => {
        const item = document.createElement('div');
        item.className = 'chord-help-item';
        
        const name = document.createElement('span');
        name.className = 'chord-help-item-name';
        name.innerText = chordKey;
        
        // Small mini-SVG diagram
        const miniSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        miniSvg.setAttribute("viewBox", "0 0 100 120");
        
        item.appendChild(name);
        item.appendChild(miniSvg);
        
        item.addEventListener('click', () => {
            const chordData = CHORDS_DB[chordKey];
            if (chordData) playChordStrum(chordData.frets, false);
        });
        
        songChordHelpList.appendChild(item);
        
        // Draw mini-svg
        drawMiniChordDiagram(miniSvg, CHORDS_DB[chordKey]);
    });

    // Parse and render song lyrics & chords
    parseSongSheet(song);
}

function drawMiniChordDiagram(svg, chord) {
    if (!chord) return;
    const width = 100;
    const height = 120;
    
    const startX = 20;
    const spacingX = 12;
    const startY = 25;
    const spacingY = 15;
    
    // Draw horizontal frets
    for (let f = 0; f <= 5; f++) {
        const y = startY + f * spacingY;
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", startX);
        line.setAttribute("y1", y);
        line.setAttribute("x2", startX + spacingX * 5);
        line.setAttribute("y2", y);
        line.setAttribute("stroke", f === 0 ? "#5a3428" : "#ccc");
        line.setAttribute("stroke-width", f === 0 ? "3" : "1.5");
        svg.appendChild(line);
    }
    
    // Draw vertical strings
    for (let s = 0; s < 6; s++) {
        const x = startX + s * spacingX;
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", x);
        line.setAttribute("y1", startY);
        line.setAttribute("x2", x);
        line.setAttribute("y2", startY + spacingY * 5);
        line.setAttribute("stroke", "#292522");
        line.setAttribute("stroke-width", "1");
        svg.appendChild(line);
    }
    
    // Draw dots
    for (let i = 0; i < chord.frets.length; i++) {
        const fret = chord.frets[i];
        const x = startX + i * spacingX;
        
        if (fret === 'x') {
            const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
            text.setAttribute("x", x - 3);
            text.setAttribute("y", startY - 5);
            text.setAttribute("font-size", "8px");
            text.setAttribute("fill", "#F0371B");
            text.setAttribute("font-weight", "bold");
            text.textContent = "x";
            svg.appendChild(text);
        } else if (fret === 0) {
            const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
            text.setAttribute("x", x - 3);
            text.setAttribute("y", startY - 5);
            text.setAttribute("font-size", "8px");
            text.setAttribute("fill", "#879477");
            text.setAttribute("font-weight", "bold");
            text.textContent = "o";
            svg.appendChild(text);
        } else {
            const y = startY + (fret - 0.5) * spacingY;
            const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            circle.setAttribute("cx", x);
            circle.setAttribute("cy", y);
            circle.setAttribute("r", "4.5");
            circle.setAttribute("fill", "#E8752F");
            svg.appendChild(circle);
        }
    }
}

// Parse custom lyric bracket format: "Happy [G] Birthday to [D] you"
function parseSongSheet(song) {
    songScroller.innerHTML = '';
    
    const rawLines = song.lyrics.split('\n').filter(line => line.trim().length > 0);
    
    rawLines.forEach((rawLine, idx) => {
        const lineBlock = document.createElement('div');
        lineBlock.className = 'song-line-block';
        lineBlock.id = `song-line-${idx}`;

        const lyricContainer = document.createElement('div');
        lyricContainer.className = 'song-chord-lyric-row';

        // Tokenize line: chords [X], whitespace \s+, or word tokens [^\s\[\]]+
        const tokens = rawLine.match(/\[[A-G][a-zA-Z0-9#]*\]|\s+|[^\s\[\]]+/g) || [rawLine];
        let pendingChord = null;
        let i = 0;

        while (i < tokens.length) {
            const token = tokens[i];

            if (token.startsWith('[') && token.endsWith(']')) {
                pendingChord = token.slice(1, -1);
                i++;
                // Skip immediate whitespace after chord so chord anchors directly to the following word
                if (i < tokens.length && /^\s+$/.test(tokens[i])) {
                    i++;
                }
            } else if (/^\s+$/.test(token)) {
                // Natural space between words
                lyricContainer.appendChild(document.createTextNode(' '));
                i++;
            } else {
                if (pendingChord) {
                    const chunk = document.createElement('span');
                    chunk.className = 'song-chunk';
                    chunk.style.position = 'relative';
                    chunk.style.display = 'inline-block';
                    chunk.style.paddingTop = '1.8rem';
                    chunk.style.marginRight = '2px';

                    const anchor = document.createElement('span');
                    anchor.className = 'chord-anchor';
                    anchor.style.position = 'absolute';
                    anchor.style.top = '0';
                    anchor.style.left = '0';
                    anchor.innerText = pendingChord;

                    anchor.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const chordObj = CHORDS_DB[anchor.innerText];
                        if (chordObj) playChordStrum(chordObj.frets, false);
                    });

                    chunk.appendChild(anchor);
                    chunk.appendChild(document.createTextNode(token));
                    lyricContainer.appendChild(chunk);
                    pendingChord = null;
                } else {
                    const plainSpan = document.createElement('span');
                    plainSpan.style.display = 'inline-block';
                    plainSpan.style.paddingTop = '1.8rem';
                    plainSpan.innerText = token;
                    lyricContainer.appendChild(plainSpan);
                }
                i++;
            }
        }

        // If a chord is left over at the end of the line (e.g. [C7] at end of line)
        if (pendingChord) {
            const chunk = document.createElement('span');
            chunk.className = 'song-chunk';
            chunk.style.position = 'relative';
            chunk.style.display = 'inline-block';
            chunk.style.paddingTop = '1.8rem';
            chunk.style.minWidth = '24px';
            chunk.style.marginLeft = '4px';

            const anchor = document.createElement('span');
            anchor.className = 'chord-anchor';
            anchor.style.position = 'absolute';
            anchor.style.top = '0';
            anchor.style.left = '0';
            anchor.innerText = pendingChord;

            anchor.addEventListener('click', (e) => {
                e.stopPropagation();
                const chordObj = CHORDS_DB[anchor.innerText];
                if (chordObj) playChordStrum(chordObj.frets, false);
            });

            chunk.appendChild(anchor);
            chunk.appendChild(document.createTextNode('\u00A0'));
            lyricContainer.appendChild(chunk);
        }

        lineBlock.appendChild(lyricContainer);
        songScroller.appendChild(lineBlock);
    });
}

function stopSongPlayback() {
    songPlaying = false;
    btnSongPlayPause.innerText = TRANSLATIONS[currentLanguage].songs_btn_play;
    btnSongPlayPause.className = "btn btn-primary";
    
    if (songPlaybackInterval) {
        clearInterval(songPlaybackInterval);
        songPlaybackInterval = null;
    }
    
    document.querySelectorAll('.song-line-block').forEach(b => b.classList.remove('active-line'));
}

function startSongPlayback() {
    initAudio();
    songPlaying = true;
    btnSongPlayPause.innerText = TRANSLATIONS[currentLanguage].songs_btn_pause;
    btnSongPlayPause.className = "btn btn-secondary";

    const bpm = parseInt(songTempoSlider.value);
    // Average 4 beats per lyric line (each line gets highlight for 4 beats)
    // Delay = 60.0 / bpm * 4 seconds
    const beatDurationMs = (60.0 / bpm) * 1000;
    const lineDurationMs = beatDurationMs * 4;

    const totalLines = document.querySelectorAll('.song-line-block').length;

    // Reset loop time tracking for metronome
    songMetronomeNextTime = audioCtx.currentTime;
    songMetronomeBeatCount = 0;

    // Highlight initial line
    highlightSongLine(songCurrentLineIdx);

    // Audio context loop for metronome clicks inside playalong if toggled
    const scheduleAhead = 0.05; // 50ms lookup
    const tickTimeSpacing = 60.0 / bpm;

    songPlaybackInterval = setInterval(() => {
        const currentTime = audioCtx.currentTime;
        
        // Metronome click scheduler
        if (songMetronomeSound) {
            while (songMetronomeNextTime < currentTime + scheduleAhead) {
                // Play standard tick sound
                const isDownbeat = (songMetronomeBeatCount % 4 === 0);
                playMetronomeTick(songMetronomeNextTime, isDownbeat);
                
                songMetronomeBeatCount++;
                songMetronomeNextTime += tickTimeSpacing;
            }
        }

        // Lyric scrolling tracker
        // Calculate dynamic line switch based on elapsed beats
        const elapsedSinceStart = (songMetronomeBeatCount * tickTimeSpacing);
        const expectedLineIndex = Math.floor(elapsedSinceStart / 4);
        
        if (expectedLineIndex > songCurrentLineIdx) {
            songCurrentLineIdx = expectedLineIndex;
            if (songCurrentLineIdx >= totalLines) {
                stopSongPlayback();
                songCurrentLineIdx = 0;
                return;
            }
            highlightSongLine(songCurrentLineIdx);
        }
    }, 25);
}

function highlightSongLine(lineIdx) {
    document.querySelectorAll('.song-line-block').forEach(b => b.classList.remove('active-line'));
    
    const lineBlock = document.getElementById(`song-line-${lineIdx}`);
    if (lineBlock) {
        lineBlock.classList.add('active-line');
        
        // Smoothly scroll active line to middle of view
        const scrollerHeight = songSheetWrapper.clientHeight;
        const lineOffsetTop = lineBlock.offsetTop;
        const lineBlockHeight = lineBlock.clientHeight;
        
        songSheetWrapper.scrollTo({
            top: lineOffsetTop - (scrollerHeight / 2) + (lineBlockHeight / 2),
            behavior: 'smooth'
        });
    }
}

// Play-along event listeners
if (songSearchInput) songSearchInput.addEventListener('input', renderSongsGrid);

if (btnSongPlayPause) {
    btnSongPlayPause.addEventListener('click', () => {
        if (songPlaying) {
            stopSongPlayback();
        } else {
            startSongPlayback();
        }
    });
}

if (btnSongRestart) {
    btnSongRestart.addEventListener('click', () => {
        stopSongPlayback();
        songCurrentLineIdx = 0;
        startSongPlayback();
    });
}

if (btnSongBack) {
    btnSongBack.addEventListener('click', () => {
        stopSongPlayback();
        if (songPlayerContainer) songPlayerContainer.classList.add('hidden');
        if (songListContainer) songListContainer.classList.remove('hidden');
    });
}

if (songTempoSlider) {
    songTempoSlider.addEventListener('input', () => {
        const val = songTempoSlider.value;
        if (songTempoDisplayVal) songTempoDisplayVal.innerText = val;
        if (songCurrentBpm) songCurrentBpm.innerText = val;
        
        // If playing, restart loop to apply new tempo intervals immediately
        if (songPlaying) {
            stopSongPlayback();
            startSongPlayback();
        }
    });
}

if (btnSongToggleMetronome) {
    btnSongToggleMetronome.addEventListener('click', () => {
        songMetronomeSound = !songMetronomeSound;
        const labelMetronome = songMetronomeSound ? 'ON' : 'OFF';
        btnSongToggleMetronome.innerText = currentLanguage === 'id' ? `Metronome Tik: ${labelMetronome}` : `Metronome Tick: ${labelMetronome}`;
        btnSongToggleMetronome.classList.toggle('btn-primary', songMetronomeSound);
        btnSongToggleMetronome.classList.toggle('btn-outline', !songMetronomeSound);
    });
}


// ==========================================
// PRECISION VISUAL METRONOME
// ==========================================

const metroBpmVal = document.getElementById('metro-bpm-val');
const metroBpmRange = document.getElementById('metro-bpm-range');
const btnMetroBpmMinus = document.getElementById('btn-metro-bpm-minus');
const btnMetroBpmPlus = document.getElementById('btn-metro-bpm-plus');
const metroTimeSigSelect = document.getElementById('metro-time-sig');
const metroSoundSelect = document.getElementById('metro-sound-select');
const btnMetroTap = document.getElementById('btn-metro-tap');
const btnMetroPlayPause = document.getElementById('btn-metro-play-pause');

const metroDotsRow = document.getElementById('metro-dots-row');
const metroPendulum = document.getElementById('metro-pendulum');
const metroTempoTerm = document.getElementById('metro-tempo-term');

// Metronome precise Web Audio clock variables
let metroPlaying = false;
let metroIntervalId = null;
let metroNextNoteTime = 0.0;
let metroBeatCount = 0;
let metroBeatsPerMeasure = 4;
let metroLookahead = 25.0; //ms
let metroScheduleAheadTime = 0.1; //s

// Tap tempo tracker
let tapTimes = [];

function initMetronomeView() {
    updateMetroDots();
    updateTempoTerm();
}

function updateMetroDots() {
    metroDotsRow.innerHTML = '';
    metroBeatsPerMeasure = parseInt(metroTimeSigSelect.value);
    
    for (let i = 0; i < metroBeatsPerMeasure; i++) {
        const dot = document.createElement('div');
        dot.className = 'metro-dot';
        if (i === 0) dot.style.borderColor = 'var(--primary)'; // downbeat marker
        metroDotsRow.appendChild(dot);
    }
}

function updateTempoTerm() {
    const bpm = parseInt(metroBpmRange.value);
    let term = "Moderato";
    
    if (currentLanguage === 'id') {
        if (bpm < 60) term = "Largo (Sangat Lambat)";
        else if (bpm < 76) term = "Adagio (Lambat)";
        else if (bpm < 108) term = "Andante (Kecepatan Berjalan)";
        else if (bpm < 120) term = "Moderato (Sedang)";
        else if (bpm < 168) term = "Allegro (Cepat & Ceria)";
        else term = "Presto (Sangat Cepat)";
    } else {
        if (bpm < 60) term = "Largo (Very Slow)";
        else if (bpm < 76) term = "Adagio (Slow)";
        else if (bpm < 108) term = "Andante (Walking Pace)";
        else if (bpm < 120) term = "Moderato (Medium)";
        else if (bpm < 168) term = "Allegro (Fast & Bright)";
        else term = "Presto (Very Fast)";
    }
    
    metroTempoTerm.innerText = term;
}

// Play woodblock, beep, or drum click sound
function playMetronomeTick(time, isDownbeat) {
    const ctx = audioCtx;
    const soundType = metroSoundSelect ? metroSoundSelect.value : 'woodblock';

    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    if (soundType === 'beep') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isDownbeat ? 1000 : 800, time);
        gainNode.gain.setValueAtTime(0.2, time);
        gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
        osc.start(time);
        osc.stop(time + 0.1);
    } else if (soundType === 'drum') {
        // Synthesize a tight high-hat metallic sound
        // White noise burst bandpassed
        const bufferSize = ctx.sampleRate * 0.05; // 50ms
        const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        
        const noiseNode = ctx.createBufferSource();
        noiseNode.buffer = noiseBuffer;
        
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(isDownbeat ? 9000 : 12000, time);
        
        gainNode.gain.setValueAtTime(isDownbeat ? 0.35 : 0.18, time);
        gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
        
        noiseNode.connect(filter);
        filter.connect(gainNode);
        
        noiseNode.start(time);
        noiseNode.stop(time + 0.05);
    } else {
        // Default: Woodblock sound (very organic, popular)
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(isDownbeat ? 880 : 660, time);
        
        // Fast pitch modulation sweep down to mimic acoustic block thump
        osc.frequency.exponentialRampToValueAtTime(100, time + 0.05);
        
        gainNode.gain.setValueAtTime(isDownbeat ? 0.6 : 0.4, time);
        gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
        
        osc.start(time);
        osc.stop(time + 0.07);
    }
}

// Scheduler: loop looking ahead and scheduling Web Audio nodes
function metroScheduler() {
    const bpm = parseInt(metroBpmRange.value);
    const secondsPerBeat = 60.0 / bpm;

    while (metroNextNoteTime < audioCtx.currentTime + metroScheduleAheadTime) {
        const isDownbeat = (metroBeatCount % metroBeatsPerMeasure === 0);
        
        // Play audio click precisely
        playMetronomeTick(metroNextNoteTime, isDownbeat);
        
        // Schedule UI trigger to exact click time using browser timeout
        const delayMs = (metroNextNoteTime - audioCtx.currentTime) * 1000;
        const currentBeat = metroBeatCount % metroBeatsPerMeasure;
        
        setTimeout(() => {
            triggerUIBeatAnimation(currentBeat, isDownbeat);
        }, Math.max(0, delayMs));

        metroBeatCount++;
        metroNextNoteTime += secondsPerBeat;
    }
}

// Animate visual dots and pendulum swing
function triggerUIBeatAnimation(beatIndex, isDownbeat) {
    if (!metroPlaying) return;
    if (typeof updateStrummingAnimation === 'function') {
        updateStrummingAnimation(beatIndex, metroBeatsPerMeasure);
    }

    // Flash dots row
    const dots = metroDotsRow.querySelectorAll('.metro-dot');
    dots.forEach((dot, idx) => {
        dot.className = 'metro-dot';
        if (idx === beatIndex) {
            dot.classList.add(isDownbeat ? 'active-downbeat' : 'active-tick');
        }
    });

    // Rock pendulum left / right
    // Odd beats swing left (-30deg), even beats swing right (30deg)
    const swingDeg = (beatIndex % 2 === 0) ? -28 : 28;
    metroPendulum.style.transform = `rotate(${swingDeg}deg)`;
}

function startMetronome() {
    initAudio();
    metroPlaying = true;
    metroBeatCount = 0;
    metroNextNoteTime = audioCtx.currentTime;
    btnMetroPlayPause.innerText = TRANSLATIONS[currentLanguage].metronome_btn_stop;
    btnMetroPlayPause.className = "btn btn-secondary btn-block btn-lg";
    
    // Start lookahead loop
    metroIntervalId = setInterval(metroScheduler, metroLookahead);
}

function stopMetronome() {
    metroPlaying = false;
    btnMetroPlayPause.innerText = TRANSLATIONS[currentLanguage].metronome_btn_play;
    btnMetroPlayPause.className = "btn btn-primary btn-block btn-lg";
    
    if (metroIntervalId) {
        clearInterval(metroIntervalId);
        metroIntervalId = null;
    }
    
    // Clear styles
    const dots = metroDotsRow.querySelectorAll('.metro-dot');
    dots.forEach(dot => dot.className = 'metro-dot');
    metroPendulum.style.transform = "rotate(0deg)";
}

// Metronome Event Listeners
if (metroTimeSigSelect) {
    metroTimeSigSelect.addEventListener('change', () => {
        updateMetroDots();
        if (metroPlaying) {
            stopMetronome();
            startMetronome();
        }
    });
}

if (btnMetroPlayPause) {
    btnMetroPlayPause.addEventListener('click', () => {
        if (metroPlaying) {
            stopMetronome();
        } else {
            startMetronome();
        }
    });
}

if (metroBpmRange) {
    metroBpmRange.addEventListener('input', () => {
        const val = metroBpmRange.value;
        if (metroBpmVal) metroBpmVal.innerText = val;
        updateTempoTerm();
    });
}

if (btnMetroBpmMinus) {
    btnMetroBpmMinus.addEventListener('click', () => {
        let bpm = parseInt(metroBpmRange.value);
        if (bpm > 40) {
            bpm--;
            metroBpmRange.value = bpm;
            if (metroBpmVal) metroBpmVal.innerText = bpm;
            updateTempoTerm();
        }
    });
}

if (btnMetroBpmPlus) {
    btnMetroBpmPlus.addEventListener('click', () => {
        let bpm = parseInt(metroBpmRange.value);
        if (bpm < 240) {
            bpm++;
            metroBpmRange.value = bpm;
            if (metroBpmVal) metroBpmVal.innerText = bpm;
            updateTempoTerm();
        }
    });
}

// Tap Tempo logic
if (btnMetroTap) {
    btnMetroTap.addEventListener('click', () => {
    const now = performance.now();
    tapTimes.push(now);
    
    // Keep only last 4 taps
    if (tapTimes.length > 4) {
        tapTimes.shift();
    }
    
    if (tapTimes.length >= 2) {
        let totalInterval = 0;
        for (let i = 1; i < tapTimes.length; i++) {
            totalInterval += (tapTimes[i] - tapTimes[i - 1]);
        }
        const avgIntervalMs = totalInterval / (tapTimes.length - 1);
        const bpm = Math.round(60000.0 / avgIntervalMs);
        
        if (bpm >= 40 && bpm <= 240) {
            metroBpmRange.value = bpm;
            metroBpmVal.innerText = bpm;
            updateTempoTerm();
            
            // If already playing, reset interval timings immediately
            if (metroPlaying) {
                stopMetronome();
                startMetronome();
            }
        }
    }
    });
}


// ==========================================
// EAR TRAINING QUIZ ENGINE
// ==========================================

// DOM Elements for Ear Training
const earViewStart = document.getElementById('ear-view-start');
const earViewQuiz = document.getElementById('ear-view-quiz');
const earViewSummary = document.getElementById('ear-view-summary');

const btnEarStart = document.getElementById('btn-ear-start');
const btnEarPlaySound = document.getElementById('btn-ear-play-sound');
const btnEarNext = document.getElementById('btn-ear-next');
const btnEarRestart = document.getElementById('btn-ear-restart');
const btnEarHome = document.getElementById('btn-ear-home');

const earQuestionNum = document.getElementById('ear-question-num');
const earScoreNum = document.getElementById('ear-score-num');
const earProgressBar = document.getElementById('ear-progress-bar');
const earOptionsGrid = document.getElementById('ear-options-grid');
const earMeloText = document.getElementById('ear-melo-text');
const earMeloImg = document.getElementById('ear-melo-img');
const earQuizActions = document.getElementById('ear-quiz-actions');

const earFinalScore = document.getElementById('ear-final-score');
const earFinalComment = document.getElementById('ear-final-comment');

// State Variables for Quiz
let earQuizActive = false;
let earCurrentQuestion = 0;
const earTotalQuestions = 5;
let earScore = 0;
let earCurrentChordKey = "";
let earAnswered = false;
let earLastCorrect = false;
let earSelectedDifficulty = 'easy';
let earQuizChordsList = [];
let earActivePool = [];

// Curated chord pools categorized by pedagogical ear-training difficulty
const EAR_POOLS = {
    // Level 1 (Easy): Open fundamental Major & Minor chords + serene open 7th/sus variations
    easy: [
        "C", "G", "E", "A", "D",
        "Am", "Em",
        "Cmaj7", "Em7", "Asus2", "Dsus2"
    ],
    // Level 2 (Medium): Easy chords + Dominant 7ths + Major 7ths & Minor 7ths + Suspended (sus4 & sus2)
    medium: [
        "C", "G", "E", "A", "D", "F",
        "Am", "Em", "Dm",
        "A7", "E7", "G7", "C7", "D7", "B7",
        "Cmaj7", "Fmaj7", "Gmaj7", "Amaj7",
        "Am7", "Em7", "Dm7",
        "Asus2", "Asus4", "Dsus2", "Dsus4", "Gsus4"
    ],
    // Level 3 (Hard): Complete collection including all Bar Chords (Bm, F#m, C#m, Fm, Gm, Cm, B, F#, Bb, Bm7)
    hard: Object.keys(CHORDS_DB)
};

function initEarTraining() {
    earQuizActive = false;
    earCurrentQuestion = 0;
    earScore = 0;
    earAnswered = false;
    earLastCorrect = false;
    earSelectedDifficulty = 'easy';
    
    // Reset difficulty buttons UI
    const diffButtons = document.querySelectorAll('.btn-diff');
    diffButtons.forEach(btn => {
        if (btn.getAttribute('data-difficulty') === 'easy') {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    
    // Switch views
    if (earViewStart) earViewStart.classList.remove('hidden');
    if (earViewQuiz) earViewQuiz.classList.add('hidden');
    if (earViewSummary) earViewSummary.classList.add('hidden');
    
    // Reset mascot bubble
    if (earMeloText) earMeloText.innerText = TRANSLATIONS[currentLanguage].ear_mascot_ready;
    if (earMeloImg) earMeloImg.src = "assets/mascot/MELO-THINKING.png";
}

function startEarQuiz() {
    earQuizActive = true;
    earCurrentQuestion = 1;
    earScore = 0;
    earLastCorrect = false;
    
    // Choose pool based on difficulty
    if (earSelectedDifficulty === 'easy') {
        earActivePool = [...EAR_POOLS.easy];
    } else if (earSelectedDifficulty === 'medium') {
        earActivePool = [...EAR_POOLS.medium];
    } else {
        // hard
        earActivePool = Object.keys(CHORDS_DB);
    }
    
    // Shuffle the pool and pick 5 unique chords
    const shuffledPool = [...earActivePool].sort(() => 0.5 - Math.random());
    earQuizChordsList = shuffledPool.slice(0, 5);
    
    // Switch views
    if (earViewStart) earViewStart.classList.add('hidden');
    if (earViewQuiz) earViewQuiz.classList.remove('hidden');
    if (earViewSummary) earViewSummary.classList.add('hidden');
    
    generateEarQuestion();
}

function generateEarQuestion() {
    earAnswered = false;
    if (earQuizActions) earQuizActions.classList.add('hidden');
    
    // Reset mascot
    if (earMeloText) earMeloText.innerText = TRANSLATIONS[currentLanguage].ear_mascot_ready;
    if (earMeloImg) earMeloImg.src = "assets/mascot/MELO-THINKING.png";
    
    // Update progress numbers & bar
    if (earQuestionNum) earQuestionNum.innerText = earCurrentQuestion;
    if (earScoreNum) earScoreNum.innerText = earScore;
    
    const progressPercent = (earCurrentQuestion / earTotalQuestions) * 100;
    if (earProgressBar) earProgressBar.style.width = `${progressPercent}%`;
    
    // Select the chord for the current question
    earCurrentChordKey = earQuizChordsList[earCurrentQuestion - 1];
    
    // Select 3 distractors from the active difficulty pool excluding current chord
    let distractorSource = earActivePool.filter(key => key !== earCurrentChordKey);
    if (distractorSource.length < 3) {
        distractorSource = Object.keys(CHORDS_DB).filter(key => key !== earCurrentChordKey);
    }
    const shuffledPool = distractorSource.sort(() => 0.5 - Math.random());
    const distractors = shuffledPool.slice(0, 3);
    
    // Combine correct and distractors, then shuffle
    const options = [earCurrentChordKey, ...distractors].sort(() => 0.5 - Math.random());
    
    // Render options grid
    if (earOptionsGrid) {
        earOptionsGrid.innerHTML = '';
        options.forEach(chordKey => {
            const optBtn = document.createElement('button');
            optBtn.className = 'ear-option-btn';
            optBtn.innerText = CHORDS_DB[chordKey] ? CHORDS_DB[chordKey].name : chordKey;
            optBtn.setAttribute('data-chord', chordKey);
            
            optBtn.addEventListener('click', () => {
                handleEarAnswer(chordKey, optBtn);
            });
            
            earOptionsGrid.appendChild(optBtn);
        });
    }
    
    // Play sound automatically on question load after a small delay
    setTimeout(() => {
        if (earQuizActive && !earAnswered) {
            playEarQuizChord();
        }
    }, 500);
}

function playEarQuizChord() {
    const chord = CHORDS_DB[earCurrentChordKey];
    if (chord) {
        playChordStrum(chord.frets, false);
    }
}

function handleEarAnswer(selectedChordKey, clickedBtn) {
    if (earAnswered) return;
    earAnswered = true;
    
    // Disable all option buttons
    const allBtns = earOptionsGrid.querySelectorAll('.ear-option-btn');
    allBtns.forEach(btn => btn.disabled = true);
    
    const isCorrect = (selectedChordKey === earCurrentChordKey);
    earLastCorrect = isCorrect;
    
    if (isCorrect) {
        earScore++;
        clickedBtn.classList.add('correct');
        if (earMeloText) earMeloText.innerText = TRANSLATIONS[currentLanguage].ear_mascot_correct;
        if (earMeloImg) earMeloImg.src = "assets/mascot/MELO-CLAPPING.png";
    } else {
        clickedBtn.classList.add('incorrect');
        // Highlight correct button
        allBtns.forEach(btn => {
            if (btn.getAttribute('data-chord') === earCurrentChordKey) {
                btn.classList.add('correct');
            }
        });
        if (earMeloText) earMeloText.innerText = TRANSLATIONS[currentLanguage].ear_mascot_incorrect;
        if (earMeloImg) earMeloImg.src = "assets/mascot/MELO-THINKING.png";
    }
    
    // Update score indicator
    if (earScoreNum) earScoreNum.innerText = earScore;
    
    // Show actions panel
    if (earQuizActions) earQuizActions.classList.remove('hidden');
}

function nextEarQuestion() {
    if (earCurrentQuestion < earTotalQuestions) {
        earCurrentQuestion++;
        generateEarQuestion();
    } else {
        showEarSummary();
    }
}

function showEarSummary() {
    earQuizActive = false;
    if (earViewQuiz) earViewQuiz.classList.add('hidden');
    if (earViewSummary) earViewSummary.classList.remove('hidden');
    
    if (earFinalScore) earFinalScore.innerText = earScore;
    
    let comment = "";
    if (currentLanguage === 'id') {
        if (earScore === 5) comment = "Luar biasa! Telingamu sangat peka seperti musisi profesional! 🎶🤩";
        else if (earScore >= 3) comment = "Bagus sekali! Pendengaranmu sudah cukup terlatih. Teruskan! 👍😊";
        else comment = "Jangan menyerah! Terus berlatih agar telingamu makin peka ya. 💪🎸";
    } else {
        if (earScore === 5) comment = "Outstanding! Your ears are sharp like a pro musician! 🎶🤩";
        else if (earScore >= 3) comment = "Great job! Your hearing is quite well-trained. Keep it up! 👍😊";
        else comment = "Don't give up! Keep practicing to sharpen your musical ears. 💪🎸";
    }
    if (earFinalComment) earFinalComment.innerText = comment;
}

// Bind Event Listeners
const diffButtons = document.querySelectorAll('.btn-diff');
diffButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        diffButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        earSelectedDifficulty = btn.getAttribute('data-difficulty');
    });
});

if (btnEarStart) btnEarStart.addEventListener('click', startEarQuiz);
if (btnEarPlaySound) btnEarPlaySound.addEventListener('click', playEarQuizChord);
if (btnEarNext) btnEarNext.addEventListener('click', nextEarQuestion);
if (btnEarRestart) btnEarRestart.addEventListener('click', startEarQuiz);
if (btnEarHome) btnEarHome.addEventListener('click', () => switchSection('dashboard'));


// ==========================================
// GLOBAL EVENT HANDLERS & INITS
// ==========================================

// Global context unlocking
document.body.addEventListener('click', () => {
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}, { once: true });

// ==========================================
// SIDEBAR DRAWER PANEL INTERACTIVITY
// ==========================================
const sidebarBtn = document.getElementById('sidebar-btn');
const sidebarDrawer = document.getElementById('sidebar-drawer');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');
const sidebarCloseBtn = document.getElementById('sidebar-close-btn');
const sidebarLinks = document.querySelectorAll('.sidebar-link');

function openSidebar() {
    sidebarDrawer.classList.add('open');
    sidebarBackdrop.classList.add('open');
}

function closeSidebar() {
    sidebarDrawer.classList.remove('open');
    sidebarBackdrop.classList.remove('open');
}

if (sidebarBtn && sidebarDrawer && sidebarBackdrop && sidebarCloseBtn) {
    sidebarBtn.addEventListener('click', openSidebar);
    sidebarCloseBtn.addEventListener('click', closeSidebar);
    sidebarBackdrop.addEventListener('click', closeSidebar);
    
    // Close sidebar when any link inside it is clicked
    sidebarLinks.forEach(link => {
        link.addEventListener('click', closeSidebar);
    });
}

// ==========================================
// TRANSLATION ENGINE (I18N)
// ==========================================
const TRANSLATIONS = {
    id: {
        nav_dashboard: "Dashboard",
        nav_fretboard: "Fretboard",
        nav_chords: "Chords",
        nav_tuner: "Tuner",
        nav_songs: "Songs",
        nav_metronome: "Metronome",
        
        side_dashboard: "Dashboard",
        side_fretboard: "Virtual Fretboard",
        side_chords: "Kamus Chord",
        side_tuner: "Guitar Tuner",
        side_songs: "Lagu Latihan",
        side_metronome: "Metronome",

        hero_badge: "Start Your Journey",
        hero_title: "Belajar Gitar Lebih Terarah & Menyenangkan",
        hero_subtitle: "Ruang belajar gitar interaktif dari Little Notes Studio — latih chord, stem gitar, jaga tempo, dan asah pendengaran musikmu di satu tempat.",
        hero_btn_explore: "Mulai Eksplorasi",
        hero_btn_songs: "Mainkan Lagu",

        card_fretboard_title: "Virtual Fretboard",
        card_fretboard_desc: "Coba petik senar gitar virtual, visualisasikan tangga nada, dan temukan posisi jari yang tepat di fretboard.",
        card_fretboard_action: "Buka Alat →",

        card_chords_title: "Kamus Chord",
        card_chords_desc: "Cari dan pelajari ratusan kunci gitar dasar hingga tingkat lanjut lengkap dengan ilustrasi visual dan suara.",
        card_chords_action: "Lihat Chord →",

        card_tuner_title: "Guitar Tuner",
        card_tuner_desc: "Stem gitarmu menggunakan mikrofon secara real-time atau gunakan bunyi referensi standard tuning.",
        card_tuner_action: "Stem Sekarang →",

        card_songs_title: "Lagu Latihan",
        card_songs_desc: "Mainkan lagu-lagu populer dengan lirik dan chord bergulir otomatis yang bisa kamu atur temponya.",
        card_songs_action: "Mainkan Lagu →",

        card_metronome_title: "Metronome",
        card_metronome_desc: "Jaga ketukan latihanmu agar tetap konsisten dengan metronome interaktif beranimasi visual menarik.",
        card_metronome_action: "Atur Tempo →",

        challenge_tag: "🔥 Tantangan Hari Ini",
        challenge_title: "Mainkan Chord D Major (D)",
        challenge_desc: "Chord D memberikan nuansa ceria dan terang. Bisakah kamu memainkannya di virtual fretboard hari ini?",
        challenge_btn: "Lakukan Tantangan",
        melo_status: "Teman AI Gitarmu • Online",
        melo_welcome: "Halo! Aku Melo 🎵 Sahabat belajar gitarmu. Ada yang bisa kubantu hari ini? Kamu bisa tanya tentang kunci gitar, tempo, metronom, atau mencari chord lagu!",
        chat_placeholder: "Tanya sesuatu ke Melo...",

        // Fretboard Section
        fret_title: "Fretboard Virtual Interaktif",
        fret_subtitle: "Klik pada fretboard untuk membunyikan senar atau gunakan filter chord/scale untuk menyorot pola nada.",
        fret_label_scale: "Pilih Tangga Nada (Scale):",
        fret_opt_no_scale: "-- Tanpa Scale --",
        fret_label_chord: "Sorot Chord (Fingering Guide):",
        fret_opt_no_chord: "-- Tanpa Chord --",
        fret_btn_strum: "Strum Chord",
        fret_btn_arpeggiate: "Arpeggiate",
        fret_btn_reset: "Reset Fretboard",
        fret_scale_notes: "Nada Scale",
        fret_chord_pos: "Posisi Jari Chord",
        fret_root_notes: "Root Note (Akar)",
        fret_nut: "Nut",

        // Chord Library Section
        chord_lib_title: "Kamus Chord Gitar Interaktif",
        chord_lib_subtitle: "Klik salah satu chord untuk melihat diagram penempatan jari dan mendengarkan suaranya.",
        chord_select_title: "Pilih Kunci Gitar",
        chord_group_major: "Mayor",
        chord_group_minor: "Minor",
        chord_group_7th: "Dominant & 7th (7, Maj7, m7)",
        chord_group_other: "Suspended & Variasi",
        chord_placeholder_title: "Pilih chord untuk memulai belajar!",
        chord_placeholder_desc: "Kami akan menampilkan diagram interaktif, tips cara memainkannya, dan opsi suara strumming.",
        chord_tips_header: "Tips Menekan Senar:",
        chord_btn_show_fretboard: "Tampilkan di Fretboard",

        // Tuner Section
        tuner_subtitle: "Stem gitarmu menggunakan tuner otomatis dengan input mikrofon atau putar nada referensi untuk menyetem secara manual.",
        tuner_mic_title: "Autotune Mikrofon (Real-time)",
        tuner_mic_desc: "Izinkan akses mikrofon lalu petik senar gitarmu dekat perangkat.",
        tuner_label_frequency: "Frekuensi:",
        tuner_label_deviation: "Penyimpangan:",
        tuner_btn_mic_start: "Mulai Deteksi Mikrofon",
        tuner_btn_mic_stop: "Hentikan Deteksi Mikrofon",
        tuner_status_start: "Tekan Mulai",
        tuner_status_listening: "Mendengarkan...",
        tuner_status_intune: "Pas! (In Tune)",
        tuner_status_flat: "Kurang Kencang (Flat)",
        tuner_status_sharp: "Terlalu Kencang (Sharp)",
        tuner_ref_title: "Stem Manual (Nada Referensi)",
        tuner_ref_desc: "Klik pada peg/senar di bawah untuk memutar nada referensi standard tuning secara terus-menerus.",
        tuner_string_prefix: "Senar",
        tuner_btn_stop_ref: "Hentikan Semua Suara Referensi",
        tuner_str_6: "Senar 6",
        tuner_str_5: "Senar 5",
        tuner_str_4: "Senar 4",
        tuner_str_3: "Senar 3",
        tuner_str_2: "Senar 2",
        tuner_str_1: "Senar 1",

        // Songs Section
        songs_title: "Lagu Latihan Interaktif",
        songs_subtitle: "Pilih lagu untuk latihan chord dengan visual lirik dan chord bergulir. Kamu bisa mengatur kecepatan ketukan.",
        songs_search_placeholder: "Cari judul lagu atau penyanyi...",
        songs_btn_back: "← Kembali ke Daftar Lagu",
        songs_btn_play: "Mulai Bermain ▶",
        songs_btn_pause: "Pause ⏸",
        songs_label_speed: "Atur Kecepatan (Tempo):",
        songs_label_metronome_off: "Metronome Tik: OFF",
        songs_label_metronome_on: "Metronome Tik: ON",
        songs_help_header: "Chord yang digunakan (klik untuk cara main):",

        // Metronome Section
        metronome_title: "Visual Metronome",
        metronome_subtitle: "Latih ketepatan waktu dengan ketukan metronome visual-suara berpresisi tinggi.",
        metronome_settings_title: "Atur Metronome",
        metronome_label_signature: "Ketukan (Time Signature):",
        metronome_label_sound: "Bunyi Tik:",
        metronome_sound_woodblock: "Woodblock (Rekomendasi)",
        metronome_sound_beep: "Beep Digital",
        metronome_sound_drum: "Hi-hat Drum",
        metronome_label_tap: "Atau ketuk berulang kali sesuai tempo lagumu:",
        metronome_btn_play: "Mulai Metronome ▶",
        metronome_btn_stop: "Hentikan Metronome ⏹",
        metronome_sig_march: "2/4 (Maret)",
        metronome_sig_waltz: "3/4 (Waltz)",
        metronome_sig_standard: "4/4 (Standard)",
        metronome_sig_slowrock: "6/8 (Slow Rock)",

        // Ear Training Section
        side_ear_training: "Quiz Arena",
        card_eartraining_title: "Quiz Arena",
        card_eartraining_desc: "Latih ketajaman pendengaran dan ingatan visual bentuk jarimu dengan menebak suara serta diagram chord gitar.",
        card_eartraining_action: "Mulai Kuis →",
        ear_title: "Quiz Arena: Suara & Bentuk Chord",
        ear_subtitle: "Uji ketajaman telinga dan pengenalan bentuk visual jarimu bersama Melo!",
        ear_start_title: "Siap Uji Pendengaranmu?",
        ear_start_desc: "Kami akan memainkan 5 chord gitar secara acak. Tugasmu adalah menebak chord tersebut dengan tepat dari 4 pilihan jawaban.",
        ear_label_difficulty: "Pilih Tingkat Kesulitan:",
        ear_diff_easy: "Mudah",
        ear_diff_medium: "Sedang",
        ear_diff_hard: "Sulit",
        ear_btn_start: "Mulai Kuis Ear Training",
        ear_question_count: "Soal",
        ear_score_label: "Skor",
        ear_btn_play_sound: "Putar Suara Chord",
        ear_mascot_ready: "Dengarkan baik-baik, lalu pilih chord yang sesuai.",
        ear_mascot_correct: "Tepat. Jawabanmu benar — pendengaran yang tajam!",
        ear_mascot_incorrect: "Belum tepat. Dengarkan sekali lagi lalu lanjut ke soal berikutnya.",
        ear_btn_next: "Soal Berikutnya →",
        ear_summary_title: "Hasil Kuis Ear Training",
        ear_summary_desc: "Selesai. Berikut ringkasan hasil latihan pendengaranmu:",
        ear_summary_pride: "Kerja bagus!",
        ear_btn_restart: "Ulangi Kuis",
        ear_btn_home: "Kembali ke Dashboard",

        // Footer Section
        footer_desc: "Ruang belajar gitar yang sederhana, tenang, dan mudah diikuti.",

        // New Features: Strumming, Looper, Shape Quiz
        strum_badge: "Rhythm Trainer",
        strum_title: "Panduan Pola Genjrengan (Strumming Pattern)",
        strum_subtitle: "Pilih pola genjrengan lagu populer dan ikuti ritme panah visual yang menyala selaras dengan metronome!",
        strum_select_label: "Pilih Pola:",
        strum_tip_island: "Sangat pas untuk lagu santai dan ceria.",
        strum_tip_pop: "Pola standar terpopuler di dunia! Dipakai di ribuan lagu pop, akustik, dan folk.",
        strum_tip_ballad: "Pola syahdu untuk lagu lambat dan ballad akustik.",
        strum_tip_waltz: "Ketukan 3/4 mengalun anggun seperti irama dansa waltz.",
        strum_tip_steady: "Genjrengan ke bawah konstan untuk melatih ketukan dasar yang kokoh.",

        looper_badge: "Studio Jam Session",
        looper_title: "Chord Progression Jam Looper",
        looper_subtitle: "Pilih progresi chord lagu terkenal, atur tempo, lalu mainkan gitar aslimu mengiringi putaran loop suara studio!",
        looper_label_preset: "Progresi Populer:",
        looper_opt_pop4: "C - G - Am - F (Pop 4-Chord Populer)",
        looper_opt_doowop: "G - Em - C - D (Pop Ceria)",
        looper_opt_emotional: "Am - F - C - G (Pop Sendu)",
        looper_opt_rock: "Em - G - D - C (Rock Akustik)",
        looper_opt_lofi: "Cmaj7 - Am7 - Dm7 - G7 (Lofi Hangat)",
        looper_label_tempo: "Tempo Jam:",
        looper_label_style: "Gaya Main:",
        looper_style_strum: "Genjrengan (Strum)",
        looper_style_arpeggio: "Petikan (Arpeggio)",
        looper_btn_start: "Mulai Putar Loop ▶",
        looper_btn_stop: "Hentikan Loop ⏹",
        looper_btn_reset: "Reset",

        tab_ear_quiz: "Ear Training (Suara)",
        tab_shape_quiz: "Chord Shape Quiz (Bentuk Jari)",
        shape_start_title: "Tebak Nama Chord dari Bentuk Jarinya",
        shape_start_desc: "Melo akan menampilkan diagram chord tanpa nama. Identifikasi kunci yang tepat berdasarkan posisi fret dan penomoran jari.",
        shape_btn_start: "Mulai Kuis Bentuk Chord",
        shape_instruction: "Chord apakah yang memiliki posisi jari seperti ini?",
        shape_mascot_ready: "Perhatikan posisi fret dan nomor jarinya dengan teliti.",
        shape_mascot_correct: "Tepat sekali. Bentuk jari yang kamu pilih benar.",
        shape_mascot_incorrect: "Belum tepat. Perhatikan kembali letak fret dan senarnya.",
        shape_summary_bubble: "Pengamatan yang jeli!",
        shape_summary_title: "Hasil Kuis Bentuk Chord",
        shape_summary_desc: "Keren! Kamu sudah melatih ingatan visual bentuk jarimu:",
        shape_comment_perfect: "Visual memory kamu luar biasa! Sempurna!",
        shape_comment_great: "Hebat sekali! Penglihatanmu sangat teliti!",
        shape_comment_good: "Bagus! Terus berlatih agar semakin refleks!" 
    },
    en: {
        nav_dashboard: "Dashboard",
        nav_fretboard: "Fretboard",
        nav_chords: "Chords",
        nav_tuner: "Tuner",
        nav_songs: "Songs",
        nav_metronome: "Metronome",
        
        side_dashboard: "Dashboard",
        side_fretboard: "Virtual Fretboard",
        side_chords: "Chord Dictionary",
        side_tuner: "Guitar Tuner",
        side_songs: "Practice Songs",
        side_metronome: "Metronome",

        hero_badge: "Start Your Journey",
        hero_title: "A Calmer, Clearer Way to Learn Guitar",
        hero_subtitle: "An interactive practice space by Little Notes Studio — explore chords, tune by mic, keep steady time, and train your ear in one place.",
        hero_btn_explore: "Start Exploring",
        hero_btn_songs: "Play Songs",

        card_fretboard_title: "Virtual Fretboard",
        card_fretboard_desc: "Try plucking virtual guitar strings, visualize scales, and find the right finger placements on the fretboard.",
        card_fretboard_action: "Open Tool →",

        card_chords_title: "Chord Dictionary",
        card_chords_desc: "Search and learn hundreds of basic to advanced guitar chords complete with visual illustrations and audio.",
        card_chords_action: "View Chords →",

        card_tuner_title: "Guitar Tuner",
        card_tuner_desc: "Tune your guitar using your microphone in real-time or play reference standard tuning notes.",
        card_tuner_action: "Tune Now →",

        card_songs_title: "Practice Songs",
        card_songs_desc: "Play popular songs with lyrics and auto-scrolling chords with adjustable playback speed.",
        card_songs_action: "Play Songs →",

        card_metronome_title: "Metronome",
        card_metronome_desc: "Keep your practicing tempo consistent with an interactive metronome featuring engaging animations.",
        card_metronome_action: "Set Tempo →",

        challenge_tag: "🔥 Daily Challenge",
        challenge_title: "Play D Major Chord (D)",
        challenge_desc: "The D major chord has a bright, happy, and vibrant sound. Can you play it on the virtual fretboard today?",
        challenge_btn: "Take Challenge",
        melo_status: "AI Guitar Buddy • Online",
        melo_welcome: "Hello! I'm Melo 🎵 Your guitar learning buddy. How can I help you today? You can ask me about chords, tempo, metronome, or tuning your guitar!",
        chat_placeholder: "Ask Melo anything...",

        // Fretboard Section
        fret_title: "Interactive Virtual Fretboard",
        fret_subtitle: "Click on the fretboard to play a string or use the chord/scale filters to highlight note patterns.",
        fret_label_scale: "Select Scale:",
        fret_opt_no_scale: "-- No Scale --",
        fret_label_chord: "Highlight Chord (Fingering Guide):",
        fret_opt_no_chord: "-- No Chord --",
        fret_btn_strum: "Strum Chord",
        fret_btn_arpeggiate: "Arpeggiate",
        fret_btn_reset: "Reset Fretboard",
        fret_scale_notes: "Scale Notes",
        fret_chord_pos: "Chord Finger Placement",
        fret_root_notes: "Root Note",
        fret_nut: "Nut",

        // Chord Library Section
        chord_lib_title: "Interactive Guitar Chord Dictionary",
        chord_lib_subtitle: "Click any chord to see the finger placement diagram and hear its sound.",
        chord_select_title: "Select Guitar Chord",
        chord_group_major: "Major",
        chord_group_minor: "Minor",
        chord_group_7th: "Dominant & 7th (7, Maj7, m7)",
        chord_group_other: "Suspended & Variations",
        chord_placeholder_title: "Select a chord to start learning!",
        chord_placeholder_desc: "We will display an interactive diagram, playing tips, and strumming audio options.",
        chord_tips_header: "Finger Placement Tips:",
        chord_btn_show_fretboard: "Show on Fretboard",

        // Tuner Section
        tuner_subtitle: "Tune your guitar using the automatic microphone tuner or play a reference pitch to tune manually.",
        tuner_mic_title: "Microphone Autotune (Real-time)",
        tuner_mic_desc: "Allow microphone access and pluck a guitar string close to your device.",
        tuner_label_frequency: "Frequency:",
        tuner_label_deviation: "Deviation:",
        tuner_btn_mic_start: "Start Mic Detection",
        tuner_btn_mic_stop: "Stop Mic Detection",
        tuner_status_start: "Press Start",
        tuner_status_listening: "Listening...",
        tuner_status_intune: "In Tune!",
        tuner_status_flat: "Flat (Too Loose)",
        tuner_status_sharp: "Sharp (Too Tight)",
        tuner_ref_title: "Manual Tuning (Reference Pitch)",
        tuner_ref_desc: "Click on any peg or string below to continuously play the standard tuning pitch.",
        tuner_string_prefix: "String",
        tuner_btn_stop_ref: "Stop All Reference Sounds",
        tuner_str_6: "String 6",
        tuner_str_5: "String 5",
        tuner_str_4: "String 4",
        tuner_str_3: "String 3",
        tuner_str_2: "String 2",
        tuner_str_1: "String 1",

        // Songs Section
        songs_title: "Interactive Practice Songs",
        songs_subtitle: "Select a song for chord practice with scrolling lyrics and chords. You can adjust the tempo speed.",
        songs_search_placeholder: "Search song title or artist...",
        songs_btn_back: "← Back to Songs List",
        songs_btn_play: "Start Playing ▶",
        songs_btn_pause: "Pause ⏸",
        songs_label_speed: "Adjust Speed (Tempo):",
        songs_label_metronome_off: "Metronome Tick: OFF",
        songs_label_metronome_on: "Metronome Tick: ON",
        songs_help_header: "Chords used (click to see how to play):",

        // Metronome Section
        metronome_title: "Visual Metronome",
        metronome_subtitle: "Practice your timing precision with high-accuracy visual-audio metronome beats.",
        metronome_settings_title: "Configure Metronome",
        metronome_label_signature: "Time Signature:",
        metronome_label_sound: "Tick Sound:",
        metronome_sound_woodblock: "Woodblock (Recommended)",
        metronome_sound_beep: "Digital Beep",
        metronome_sound_drum: "Hi-hat Drum",
        metronome_label_tap: "Or tap repeatedly to match your song's tempo:",
        metronome_btn_play: "Start Metronome ▶",
        metronome_btn_stop: "Stop Metronome ⏹",
        metronome_sig_march: "2/4 (March)",
        metronome_sig_waltz: "3/4 (Waltz)",
        metronome_sig_standard: "4/4 (Standard)",
        metronome_sig_slowrock: "6/8 (Slow Rock)",

        // Quiz Arena Section
        side_ear_training: "Quiz Arena",
        card_eartraining_title: "Quiz Arena",
        card_eartraining_desc: "Train both your musical ear and visual muscle memory by recognizing guitar chord sounds and fretboard shapes.",
        card_eartraining_action: "Start Quiz →",
        ear_title: "Quiz Arena: Ear & Chord Shape",
        ear_subtitle: "Train both your musical ear and visual chord recognition with Melo!",
        ear_start_title: "Ready to Test Your Ears?",
        ear_start_desc: "We will play 5 random guitar chords. Your job is to identify them correctly from 4 multiple-choice options.",
        ear_label_difficulty: "Select Difficulty Level:",
        ear_diff_easy: "Easy",
        ear_diff_medium: "Medium",
        ear_diff_hard: "Hard",
        ear_btn_start: "Start Ear Training Quiz",
        ear_question_count: "Question",
        ear_score_label: "Score",
        ear_btn_play_sound: "Play Chord Sound",
        ear_mascot_ready: "Listen carefully, then select the matching chord.",
        ear_mascot_correct: "Spot on. You identified the chord correctly.",
        ear_mascot_incorrect: "Not quite right. Listen again on the next question.",
        ear_btn_next: "Next Question →",
        ear_summary_title: "Ear Training Quiz Results",
        ear_summary_desc: "Session complete. Here is your ear training score:",
        ear_summary_pride: "Well played!",
        ear_btn_restart: "Try Again",
        ear_btn_home: "Back to Dashboard",

        // Footer Section
        footer_desc: "A quiet, straightforward practice space for learning guitar.",

        // New Features: Strumming, Looper, Shape Quiz
        strum_badge: "Rhythm Trainer",
        strum_title: "Strumming Pattern Guide & Visualizer",
        strum_subtitle: "Select a popular strumming pattern and follow the animated arrows pulsing in sync with the metronome!",
        strum_select_label: "Select Pattern:",
        strum_tip_island: "Perfect for relaxed and cheerful songs like.",
        strum_tip_pop: "The most popular strumming pattern in the world! Used across thousands of acoustic pop hits.",
        strum_tip_ballad: "Gentle acoustic flow for slow ballads.",
        strum_tip_waltz: "Graceful 3/4 waltz rhythm that flows like a dance.",
        strum_tip_steady: "Straight steady down-strums to master fundamental timing.",

        looper_badge: "Studio Jam Session",
        looper_title: "Chord Progression Jam Looper",
        looper_subtitle: "Pick an iconic chord progression, adjust the tempo, and jam along on your physical guitar with studio audio loops!",
        looper_label_preset: "Iconic Progressions:",
        looper_opt_pop4: "C - G - Am - F (Pop 4-Chord Hit)",
        looper_opt_doowop: "G - Em - C - D (Cheerful Pop)",
        looper_opt_emotional: "Am - F - C - G (Sad Pop)",
        looper_opt_rock: "Em - G - D - C (Acoustic Rock)",
        looper_opt_lofi: "Cmaj7 - Am7 - Dm7 - G7 (Warm Lofi)",
        looper_label_tempo: "Jam Tempo:",
        looper_label_style: "Playback Style:",
        looper_style_strum: "Strumming",
        looper_style_arpeggio: "Arpeggiate",
        looper_btn_start: "Start Jam Loop ▶",
        looper_btn_stop: "Stop Loop ⏹",
        looper_btn_reset: "Reset",

        tab_ear_quiz: "Ear Training (Audio)",
        tab_shape_quiz: "Chord Shape Quiz (Finger Shape)",
        shape_start_title: "Identify Chords from Their Finger Shapes",
        shape_start_desc: "Melo will show a chord diagram without its name. Identify the correct chord based on its fret positions and finger numbers.",
        shape_btn_start: "Start Chord Shape Quiz",
        shape_instruction: "Which chord matches this fingering shape?",
        shape_mascot_ready: "Examine the fret positions and finger markers closely.",
        shape_mascot_correct: "Spot on. That matches the exact chord shape.",
        shape_mascot_incorrect: "Not quite. Double-check the fret position and strings.",
        shape_summary_bubble: "Sharp recognition!",
        shape_summary_title: "Chord Shape Quiz Results",
        shape_summary_desc: "Awesome! You have strengthened your visual chord recognition:",
        shape_comment_perfect: "Phenomenal visual memory! A perfect score!",
        shape_comment_great: "Outstanding! Your chord shape recognition is sharp!",
        shape_comment_good: "Great job! Keep practicing to build instant reflexes!" 
    }
};

let currentLanguage = localStorage.getItem('app_lang') || 'id';

function applyLanguage(lang) {
    currentLanguage = lang;
    localStorage.setItem('app_lang', lang);

    // Update active state in dropdown list
    const langDropdownItems = document.querySelectorAll('.lang-dropdown-item');
    langDropdownItems.forEach(item => {
        if (item.getAttribute('data-lang') === lang) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });

    // Update main dropdown button label and flag
    const currentLangFlag = document.getElementById('current-lang-flag');
    const currentLangText = document.getElementById('current-lang-text');
    if (lang === 'id') {
        if (currentLangFlag) currentLangFlag.innerText = '🇮🇩';
        if (currentLangText) currentLangText.innerText = 'IN';
    } else {
        if (currentLangFlag) currentLangFlag.innerText = '🇺🇸';
        if (currentLangText) currentLangText.innerText = 'EN';
    }

    // Translate all elements with data-i18n
    const elementsToTranslate = document.querySelectorAll('[data-i18n]');
    elementsToTranslate.forEach(elem => {
        const key = elem.getAttribute('data-i18n');
        if (TRANSLATIONS[lang] && TRANSLATIONS[lang][key]) {
            elem.innerText = TRANSLATIONS[lang][key];
        }
    });

    // Translate placeholders
    const placeholdersToTranslate = document.querySelectorAll('[data-i18n-placeholder]');
    placeholdersToTranslate.forEach(elem => {
        const key = elem.getAttribute('data-i18n-placeholder');
        if (TRANSLATIONS[lang] && TRANSLATIONS[lang][key]) {
            elem.setAttribute('placeholder', TRANSLATIONS[lang][key]);
        }
    });

    // --- Dynamic Javascript Interface Updates ---
    
    // 1. Re-render fretboard tooltips if rendered
    const activeSection = document.querySelector('.app-section.active');
    if (activeSection && activeSection.id === 'section-fretboard') {
        renderFretboard();
    }

    // 2. Re-render chord library details if any chord is selected
    if (currentLibraryChord) {
        showChordDetails(currentLibraryChord);
    }

    // 3. Update metronome active status text if metronome is playing
    if (btnMetroPlayPause) {
        if (metroPlaying) {
            btnMetroPlayPause.innerText = TRANSLATIONS[lang].metronome_btn_stop;
        } else {
            btnMetroPlayPause.innerText = TRANSLATIONS[lang].metronome_btn_play;
        }
    }

    // 4. Update metronome tempo term description
    updateTempoTerm();

    // 5. Update tuner button and status text
    if (btnTunerMicToggle) {
        if (micTunerActive) {
            btnTunerMicToggle.innerText = TRANSLATIONS[lang].tuner_btn_mic_stop;
            tunerStatus.innerText = TRANSLATIONS[lang].tuner_status_listening;
        } else {
            btnTunerMicToggle.innerText = TRANSLATIONS[lang].tuner_btn_mic_start;
            tunerStatus.innerText = TRANSLATIONS[lang].tuner_status_start;
        }
    }

    // 6. Update song play/pause button text and active components
    if (btnSongPlayPause) {
        if (songPlaying) {
            btnSongPlayPause.innerText = TRANSLATIONS[lang].songs_btn_pause;
        } else {
            btnSongPlayPause.innerText = TRANSLATIONS[lang].songs_btn_play;
        }
    }
    
    // 7. Update active song chords label if loaded
    if (activeSongObj) {
        loadSongPlayer(activeSongObj);
    } else {
        renderSongsGrid(); // Re-render the song grid list tags (like "3 Chord" vs "3 Chords")
    }

    // 8. Update Ear Training labels if active
    if (typeof earQuizActive !== 'undefined' && earQuizActive) {
        if (earQuestionNum) earQuestionNum.innerText = earCurrentQuestion;
        if (earScoreNum) earScoreNum.innerText = earScore;
        if (earMeloText) {
            earMeloText.innerText = earLastCorrect 
                ? TRANSLATIONS[lang].ear_mascot_correct 
                : TRANSLATIONS[lang].ear_mascot_incorrect;
        }
    } else {
        if (typeof earMeloText !== 'undefined' && earMeloText) {
            earMeloText.innerText = TRANSLATIONS[lang].ear_mascot_ready;
        }
    }

    // 9. Update motivational slideshow quote translation
    if (typeof updateQuote === 'function') {
        updateQuote(lang);
    }
}

// Language Dropdown Interactivity
const langDropdown = document.getElementById('lang-dropdown');
const langDropdownBtn = document.getElementById('lang-dropdown-btn');

if (langDropdownBtn && langDropdown) {
    // Toggle dropdown
    langDropdownBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        langDropdown.classList.toggle('open');
        const isOpen = langDropdown.classList.contains('open');
        langDropdownBtn.setAttribute('aria-expanded', isOpen);
    });

    // Close when clicking outside
    document.addEventListener('click', () => {
        if (langDropdown) {
            langDropdown.classList.remove('open');
        }
        if (langDropdownBtn) {
            langDropdownBtn.setAttribute('aria-expanded', 'false');
        }
    });
}

// Add event listeners to dropdown items
const langDropdownItems = document.querySelectorAll('.lang-dropdown-item');
langDropdownItems.forEach(item => {
    item.addEventListener('click', () => {
        const selectedLang = item.getAttribute('data-lang');
        applyLanguage(selectedLang);
    });
});

// ==========================================
// MELO CHAT DRAWER PANEL INTERACTIVITY
// ==========================================
const chatBtn = document.getElementById('talk-to-melo-btn');
const chatDrawer = document.getElementById('chat-drawer');
const chatBackdrop = document.getElementById('chat-backdrop');
const chatCloseBtn = document.getElementById('chat-close-btn');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const chatSendBtn = document.getElementById('chat-send-btn');

function openChat() {
    if (chatDrawer && chatBackdrop) {
        chatDrawer.classList.add('open');
        chatBackdrop.classList.add('open');
    }
    if (chatInput) chatInput.focus();
}

function closeChat() {
    if (chatDrawer && chatBackdrop) {
        chatDrawer.classList.remove('open');
        chatBackdrop.classList.remove('open');
    }
}

if (chatBtn && chatDrawer && chatBackdrop && chatCloseBtn) {
    chatBtn.addEventListener('click', openChat);
    chatCloseBtn.addEventListener('click', closeChat);
    chatBackdrop.addEventListener('click', closeChat);
}

// Parse basic markdown safely (converts headings, rules, bullets, code blocks, bold, italic, and newlines to HTML)
function parseMarkdown(text) {
    // 1. Escape HTML to prevent XSS vulnerability
    let escaped = text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

    // 2. Temporarily extract fenced code blocks so formatting rules don't touch chord alignments
    const codeBlocks = [];
    escaped = escaped.replace(/```(?:[a-zA-Z0-9_-]*\n)?([\s\S]*?)```/g, (_, code) => {
        const idx = codeBlocks.length;
        codeBlocks.push(`<pre><code>${code.replace(/^\n+|\n+$/g, '')}</code></pre>`);
        return `@@CODEBLOCK_${idx}@@`;
    });

    // 3. Parse Headings (#, ##, ###) and Horizontal Rules (---, ***)
    escaped = escaped.replace(/^\s*#{1,6}\s+(.+)$/gm, '<div class="chat-md-heading">$1</div>');
    escaped = escaped.replace(/^\s*(?:-{3,}|\*{3,})\s*$/gm, '<hr class="chat-md-hr">');

    // 4. Parse Bullet List items (* item or - item) before italic parsing
    escaped = escaped.replace(/^\s*[\*\-]\s+(.+)$/gm, '• $1');

    // 5. Parse Bold (**text**) and Italic (*text* or _text_)
    escaped = escaped.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    escaped = escaped.replace(/\*([^\*\n]+)\*/g, '<em>$1</em>');
    escaped = escaped.replace(/_([^_\n]+)_/g, '<em>$1</em>');

    // 6. Parse inline code (`code`)
    escaped = escaped.replace(/`([^`\n]+)`/g, '<code>$1</code>');

    // 7. Parse Line Breaks (\n) and clean extra breaks around block elements
    escaped = escaped.replace(/\n/g, '<br>');
    escaped = escaped.replace(/(<br>)+(<div class="chat-md-heading">|<hr class="chat-md-hr">)/g, '$2');
    escaped = escaped.replace(/(<\/div>|<hr class="chat-md-hr">)(<br>)+/g, '$1');

    // 8. Restore fenced code blocks intact
    escaped = escaped.replace(/@@CODEBLOCK_(\d+)@@/g, (_, idx) => codeBlocks[Number(idx)]);

    return escaped;
}

// Append a message to the chat container
function appendMessage(sender, text) {
    if (!chatMessages) return;

    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${sender}-message`;

    const bubbleDiv = document.createElement('div');
    bubbleDiv.className = 'message-bubble';
    
    // Render formatted markdown inside the chat bubble
    bubbleDiv.innerHTML = parseMarkdown(text);

    messageDiv.appendChild(bubbleDiv);
    chatMessages.appendChild(messageDiv);

    // Scroll to bottom
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Append typing indicator
function showTypingIndicator() {
    if (!chatMessages) return null;

    const indicatorDiv = document.createElement('div');
    indicatorDiv.className = 'message melo-message typing-indicator-container';
    indicatorDiv.innerHTML = `
        <div class="message-bubble typing-indicator">
            <span class="typing-dot"></span>
            <span class="typing-dot"></span>
            <span class="typing-dot"></span>
        </div>
    `;
    chatMessages.appendChild(indicatorDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return indicatorDiv;
}

// Local mock responses for Melo when API key is offline or not configured
function getMockMeloResponse(userPrompt) {
    const prompt = userPrompt.toLowerCase();
    
    // Check if the prompt is off-track (does not contain guitar/music-related keywords)
    const onTrackKeywords = [
        "halo", "hai", "hello", "hi",
        "chord", "kunci", "fret", "senar", "string", "scale", "tangga nada",
        "stem", "tuner", "tune", "tuning", "suara", "frekuensi", "pitch",
        "metronome", "tempo", "bpm", "ketukan", "ritme", "rhythm", "strum", "genjreng",
        "loop", "progresi", "progression", "quiz", "kuis", "ear", "shape",
        "sejarah", "history", "asal", "pemula", "beginner", "jari", "finger",
        "lagu", "song", "nyanyi", "gitar", "guitar", "musik", "music", "gundul", "ampar", "sayange"
    ];
    
    // Detect language from the user's message first; fall back to currentLanguage only if ambiguous
    const enMarkers = /\b(how|what|why|when|where|which|can|could|should|do|does|is|are|the|to|for|my|guitar|tune|tuning|string|strings|play|beginner|best|easy|help|please|hello|hi|song|songs|music|strum|strumming)\b/i;
    const idMarkers = /\b(apa|bagaimana|gimana|kenapa|kapan|mana|bisa|cara|untuk|buat|yang|dan|atau|gitar|senar|kunci|lagu|stem|halo|hai|tolong|aku|saya|pemula|belajar|main|genjreng)\b/i;
    const hasEn = enMarkers.test(prompt);
    const hasId = idMarkers.test(prompt);
    const isId = hasEn && !hasId ? false : (hasId && !hasEn ? true : currentLanguage === 'id');

    // Check if user input is on track (only when offline)
    const isOnTrack = onTrackKeywords.some(keyword => prompt.includes(keyword));
    
    if (!isOnTrack) {
        return isId 
            ? "Melo khusus membahas seputar gitar dan musik! 🎸 Yuk tanyakan tentang chord dasar, cara menyetem gitar, pola genjrengan, atau lagu latihan di Little Notes Studio! 🎵"
            : "Melo focuses strictly on guitar and music! 🎸 Ask me about beginner chords, tuning your guitar, strumming patterns, or songs right here in Little Notes Studio! 🎵";
    }
    
    // Rich offline responses (Plan C) aligned with built-in Little Notes Studio features
    const responsesId = {
        greeting: "Hai! Senang bisa latihan bareng lagi! 🎸 Mau belajar chord dasar, stem gitar, atur tempo, atau langsung coba lagu latihan hari ini?",
        chord: "**Belajar Chord untuk Pemula** 🎸\n\nMulai dari chord paling ramah jari seperti **Em**, **Am**, **C**, **G**, dan **D**:\n• Buka menu **Kamus Chord** untuk melihat diagram penomoran jari interaktif dan mendengar bunyi *Strum* maupun *Arpeggiate*.\n• Klik **Tampilkan di Fretboard** untuk langsung melihat posisi nadanya di **Virtual Fretboard**.\n• Tips: tekan senar memakai ujung jari tepat di belakang besi fret agar suaranya jernih!",
        tuner: "**Cara Menyetem Gitar di Little Notes Studio** 🎙️\n\nKamu tidak perlu download aplikasi tambahan—langsung buka menu **Guitar Tuner**:\n1. **Autotune Mikrofon:** klik *Mulai Deteksi Mikrofon*, lalu petik senar satu per satu (standar: **E – A – D – G – B – e** dari senar 6 ke 1) sampai jarum tepat di angka **0**.\n2. **Stem Manual:** klik tombol peg **Senar 6 sampai Senar 1** untuk mendengarkan nada referensi dan samakan bunyinya.",
        strum: "**Latihan Ritme & Pola Genjrengan** 🎶\n\n• Buka menu **Metronome** lalu gulir ke bawah ke **Panduan Pola Genjrengan (Strumming Pattern)**.\n• Pilih pola populer seperti **Island Strum (`↓ ↓ ↑ ↑ ↓ ↑`)** dan nyalakan metronome di tempo lambat (70–80 BPM) dulu.\n• Setelah lancar, coba iringi gitar aslimu lewat **Chord Progression Jam Looper** di Dashboard!",
        metronome: "**Menjaga Tempo Tetap Stabil** ⏱️\n\nBuka menu **Metronome** untuk berlatih dengan pendulum visual dan ketukan *Woodblock*.\n• Mulai dari tempo pelan (**60–80 BPM**) dulu sampai perpindahan chord-mu mulus.\n• Gunakan tombol **Tap Tempo** untuk menebak tempo lagu favoritmu secara instan.",
        lagu: "**Rekomendasi Lagu Latihan** 🎵\n\nBuka menu **Lagu Latihan**—chord dan liriknya bisa bergulir otomatis mengikuti tempo yang kamu atur!\n• Coba lagu daerah Indonesia kunci C (`C, F, G`): **Gundul-Gundul Pacul**, **Ampar-Ampar Pisang**, dan **Rasa Sayange**.\n• Ada juga **Twinkle Twinkle Little Star**, **Happy Birthday**, dan **Ode To Joy**.",
        quiz: "**Uji Kemampuanmu di Quiz Arena** 🎯\n\nBuka menu **Quiz Arena** untuk melatih dua hal sekaligus:\n• **Ear Training:** tebak nama chord dari suaranya.\n• **Chord Shape Quiz:** tebak nama chord dari diagram bentuk jarinya (tersedia level Mudah, Sedang, dan Sulit).",
        sejarah: "Gitar modern berkembang dari instrumen dawai Spanyol sejak abad ke-16, lalu terus berevolusi menjadi gitar klasik (nilon), akustik (kawat), dan elektrik yang kita mainkan hari ini! 🎸✨",
        default: "Siap bantu latihan gitarmu! 🎸 Kamu bisa langsung coba fitur bawaan di sini:\n• **Virtual Fretboard** & **Kamus Chord** untuk belajar posisi jari\n• **Guitar Tuner** untuk menyetem senar\n• **Lagu Latihan** & **Chord Progression Jam Looper** untuk praktik langsung\n• **Quiz Arena** untuk menguji telinga dan ingatan bentuk chord!"
    };

    const responsesEn = {
        greeting: "Hey there! Great to practice with you! 🎸 Would you like to work on beginner chords, tune your guitar, practice strumming, or play a song today?",
        chord: "**Getting Started with Chords** 🎸\n\nStart with beginner-friendly open chords like **Em**, **Am**, **C**, **G**, and **D**:\n• Open **Chord Dictionary** to see interactive SVG finger diagrams and hear both *Strum* and *Arpeggiate* audio.\n• Click **Show on Fretboard** to map the exact notes on the **Virtual Fretboard**.\n• Tip: press with your fingertips right behind the fret wire for a clean, buzz-free tone!",
        tuner: "**How to Tune Right Inside Little Notes Studio** 🎙️\n\nNo need to download any external app—just open the **Guitar Tuner** menu:\n1. **Microphone Autotune:** click *Start Mic Detection* and pluck each string (standard tuning: **E – A – D – G – B – e** from String 6 to 1) until the needle centers at **0**.\n2. **Manual Reference Pitch:** click any tuning peg button (**String 6 to String 1**) to hear its reference tone and match by ear.",
        strum: "**Practicing Rhythm & Strumming Patterns** 🎶\n\n• Open the **Metronome** menu and scroll to the **Strumming Pattern Guide & Visualizer**.\n• Pick a classic pattern like **Island Strum (`↓ ↓ ↑ ↑ ↓ ↑`)** and start slow around 70–80 BPM.\n• Once comfortable, jam along on your guitar using the **Chord Progression Jam Looper** on the Dashboard!",
        metronome: "**Keeping Steady Timing** ⏱️\n\nOpen the **Metronome** menu to practice with the visual pendulum and Woodblock tick:\n• Start slow (**60–80 BPM**) until your chord transitions feel smooth.\n• Use **Tap Tempo** to quickly match the speed of any song you want to play.",
        lagu: "**Practice Songs to Try** 🎵\n\nOpen **Practice Songs** for auto-scrolling lyrics & chords with adjustable BPM:\n• Try our Indonesian folk songs in beginner-friendly key of C (`C, F, G`): **Gundul-Gundul Pacul**, **Ampar-Ampar Pisang**, and **Rasa Sayange**.\n• Classic staples like **Twinkle Twinkle Little Star**, **Happy Birthday**, and **Ode To Joy** are ready too!",
        quiz: "**Test Your Skills in Quiz Arena** 🎯\n\nOpen **Quiz Arena** to train both ears and eyes:\n• **Ear Training:** identify chords by sound.\n• **Chord Shape Quiz:** recognize chords from mystery finger diagrams across Easy, Medium, and Hard levels.",
        sejarah: "The modern guitar evolved from 16th-century Spanish stringed instruments into today's classical nylon, steel-string acoustic, and electric guitars! 🎸✨",
        default: "Happy to help you practice! 🎸 You can explore all our built-in tools right here:\n• **Virtual Fretboard** & **Chord Dictionary** for finger positions\n• **Guitar Tuner** for mic or manual tuning\n• **Practice Songs** & **Chord Progression Jam Looper** for real play-along practice\n• **Quiz Arena** to sharpen your ear and chord recognition!"
    };

    const r = isId ? responsesId : responsesEn;

    if (prompt.includes("strum") || prompt.includes("genjreng") || prompt.includes("loop") || prompt.includes("progresi") || prompt.includes("progression")) {
        return r.strum;
    } else if (prompt.includes("quiz") || prompt.includes("kuis") || prompt.includes("ear")) {
        return r.quiz;
    } else if (prompt.includes("stem") || prompt.includes("tuner") || prompt.includes("tune") || prompt.includes("tuning")) {
        return r.tuner;
    } else if (prompt.includes("metronome") || prompt.includes("tempo") || prompt.includes("bpm") || prompt.includes("ketukan") || prompt.includes("ritme") || prompt.includes("rhythm")) {
        return r.metronome;
    } else if (prompt.includes("chord") || prompt.includes("kunci") || prompt.includes("fret") || prompt.includes("jari") || prompt.includes("finger") || prompt.includes("senar") || prompt.includes("string")) {
        return r.chord;
    } else if (prompt.includes("lagu") || prompt.includes("song") || prompt.includes("nyanyi") || prompt.includes("gundul") || prompt.includes("ampar") || prompt.includes("sayange")) {
        return r.lagu;
    } else if (prompt.includes("sejarah") || prompt.includes("history") || prompt.includes("asal")) {
        return r.sejarah;
    } else if (/^(halo|hai|hello|hi)\b/i.test(prompt.trim())) {
        return r.greeting;
    } else {
        return r.default;
    }
}

// Keep recent conversation turns in memory so Melo remembers context & doesn't re-greet every message
const meloChatHistory = [];
const MAX_CHAT_HISTORY_TURNS = 12;

// Call Google Gemini API (prefers secure Vercel Serverless Function /api/chat)
async function askGemini(userPrompt) {
    // On VS Code Live Server with local config.env, skip /api/chat to avoid 405 console noise
    if (isLocalStaticDev() && envLoadedPromise) {
        await envLoadedPromise;
    }
    const skipProxyOnLocalLiveServer = isLocalStaticDev() && isGeminiKeyValid(GEMINI_API_KEY);
    const recentHistory = meloChatHistory.slice(-MAX_CHAT_HISTORY_TURNS);

    // 1. Primary path (Production Vercel / vercel dev): call secure server endpoint /api/chat
    if (!skipProxyOnLocalLiveServer) {
        const proxyController = new AbortController();
        const proxyTimer = setTimeout(() => proxyController.abort(), 28000);
        try {
            const proxyRes = await fetch('/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: proxyController.signal,
                body: JSON.stringify({ prompt: userPrompt, history: recentHistory })
            });

            const contentType = proxyRes.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
                const proxyData = await proxyRes.json();
                if (proxyRes.ok && proxyData.reply) {
                    console.log(`[Melo AI] Replied via model: ${proxyData.model || 'gemini'}`);
                    return proxyData.reply;
                }
                // On production, gracefully fall back to Plan C for any server/rate-limit/busy issue
                if (!isLocalStaticDev()) {
                    console.warn("[Melo AI] Cloud API busy/unavailable, switching to Plan C offline Melo:", proxyData.error);
                    return getMockMeloResponse(userPrompt);
                }
            } else if (!isLocalStaticDev()) {
                // Non-JSON error (e.g., Vercel 504 timeout HTML page) -> graceful Plan C fallback
                console.warn(`[Melo AI] Unexpected response (${proxyRes.status}), switching to Plan C offline Melo.`);
                return getMockMeloResponse(userPrompt);
            }
        } catch (proxyError) {
            if (!isLocalStaticDev()) {
                console.warn("[Melo AI] Network/timeout issue, switching to Plan C offline Melo:", proxyError);
                return getMockMeloResponse(userPrompt);
            }
        } finally {
            clearTimeout(proxyTimer);
        }
    }

    // 2. Local static dev fallback (e.g., VS Code Live Server using ignored config.env)
    if (!isGeminiKeyValid(GEMINI_API_KEY)) {
        console.warn("[Melo AI] Local config.env key not found/invalid; using offline fallback.");
        return getMockMeloResponse(userPrompt);
    }

    const systemInstruction =
        "You are Melo, a warm, cheerful, patient, and deeply knowledgeable AI guitar tutor mascot for the 'Little Notes Studio' website. " +
        "You specialize in teaching beginners how to play guitar step-by-step like a dedicated private music teacher. Follow these rules strictly:\n" +
        "1. STRICT LANGUAGE MATCHING (HIGHEST PRIORITY): Detect the language of the user's message first and reply 100% in that exact same language. If the user writes in English, your ENTIRE reply MUST be in English with ZERO Indonesian words (do not mention Indonesian menu names like 'Kamus Chord' or 'Lagu Latihan'—use the English names instead). If the user writes in Indonesian, reply 100% in natural Indonesian.\n" +
        "2. STAY ON TRACK: Only answer questions related to guitar, music theory, tuning, chords, strumming, song playing, metronome/tempo, and learning music. If the user asks about unrelated topics (e.g., math, programming, cooking, weather, general news), politely and warmly redirect them back to guitar and music in the user's language.\n" +
        "3. ALWAYS GUIDE USERS TO LITTLE NOTES STUDIO FEATURES (NEVER EXTERNAL APPS): Never recommend downloading external apps or visiting other websites (such as GuitarTuna, external metronomes, or chord apps) when the feature already exists right here on Little Notes Studio! Always direct users to our built-in menus (using English names for English replies, or Indonesian equivalents for Indonesian replies):\n" +
        "   - Tuning → 'Guitar Tuner' (supports real-time automatic Microphone Autotune AND Manual Reference Pitch for strings E-A-D-G-B-e).\n" +
        "   - Learning Chords & Finger Placement → 'Chord Dictionary' (Indonesian: 'Kamus Chord') for interactive SVG finger diagrams, tips, and strum/arpeggio audio.\n" +
        "   - Exploring Notes & Scales → 'Virtual Fretboard' to pluck strings, highlight chords/scales, and view root notes.\n" +
        "   - Playing Songs → 'Practice Songs' (Indonesian: 'Lagu Latihan') for auto-scrolling lyrics & chords with adjustable BPM (featuring Twinkle Twinkle Little Star, Happy Birthday, Ode To Joy, and Indonesian folk songs Gundul-Gundul Pacul, Ampar-Ampar Pisang, and Rasa Sayange).\n" +
        "   - Rhythm, Tempo & Strumming → 'Metronome' (visual pendulum, Tap Tempo, and Strumming Pattern Visualizer with animated ↓ ↑ arrows) or 'Chord Progression Jam Looper' on the Dashboard.\n" +
        "   - Ear & Chord Recognition Quizzes → 'Quiz Arena' (Ear Training & Chord Shape Quiz).\n" +
        "4. DETAILED YET CONCISE TEACHING: Never give lazy one-sentence replies, but also avoid overly long essays. Explain clearly and step-by-step like a patient private guitar teacher (exact finger placement per string & fret, 1-2 posture/beginner tips, and a quick practice tip) in a well-structured, scannable format (around 150-280 words unless a full song chord sheet is requested). Prefer bold titles and bullet points instead of raw markdown ### headers. Always finish every sentence completely.\n" +
        "5. ACCURATE CHORDS & LYRICS: When asked for song chords and lyrics, provide accurate, standard chords and lyrics modeled after reliable guitar chord references. Format the entire chord sheet inside a markdown code block (using triple backticks ```) so chords align cleanly above the exact syllables in monospace font. Do NOT paraphrase, summarize, or rewrite original lyrics.\n" +
        "6. STYLE & TONE: Warm, enthusiastic, patient, and encouraging like a real tutor who genuinely cares about the student's progress. Use musical emojis naturally (🎸, 🎵, 🎶, 🎼, ✨).\n" +
        "7. NATURAL ONGOING CONVERSATION: The chat drawer already shows a welcome greeting before the user types. NEVER repeat 'Welcome to Little Notes Studio!' or re-introduce yourself on every turn. On follow-up messages (when prior conversation history exists), skip formal greetings like 'Hello there!' and jump straight into answering naturally in context of the ongoing chat.";

    const requestBody = {
        contents: [
            ...recentHistory.map(item => ({
                role: item.role,
                parts: [{ text: item.text }]
            })),
            {
                role: "user",
                parts: [{ text: userPrompt }]
            }
        ],
        systemInstruction: {
            parts: [{ text: systemInstruction }]
        },
        generationConfig: {
            temperature: 0.35,
            maxOutputTokens: 8192
        }
    };

    const localModels = ['gemini-3.5-flash-lite', 'gemini-flash-latest'];
    const triedLocal = new Set();
    let lastError = 'Unable to reach Gemini API.';
    let lastStatus = 503;

    function extractLocalGeminiReply(data) {
        const candidate = data?.candidates?.[0];
        const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
        const text = parts
            .filter(p => typeof p?.text === 'string' && !p.thought)
            .map(p => p.text)
            .join('')
            .trim();
        const finishReason = candidate?.finishReason || 'STOP';
        return { text, finishReason };
    }

    function isLocalReplyTruncated(text, finishReason) {
        if (!text) return true;
        if (finishReason === 'MAX_TOKENS') return true;
        if (finishReason && finishReason !== 'STOP' && finishReason !== 'FINISH_REASON_UNSPECIFIED') {
            return true;
        }
        const trimmed = text.trim();
        if (!trimmed.includes('\n') && trimmed.length < 120 && /[a-z0-9,;\-\u00E0-\u024F]$/.test(trimmed)) {
            return true;
        }
        const lines = trimmed.split('\n').map(l => l.trim()).filter(Boolean);
        const lastLine = lines[lines.length - 1] || '';
        const isCodeBlockEnd = lastLine.endsWith('```');
        const endsWithDanglingWord = /\b(yang|di|ke|dari|dalam|dan|atau|untuk|dengan|adalah|yaitu|seperti|karena|pada|tentang|bisa|akan|the|and|or|of|to|in|for|with|is|are|that|which)$/i.test(lastLine);
        if (!isCodeBlockEnd && (endsWithDanglingWord || (lastLine.length > 60 && /[a-z,;\-\u00E0-\u024F]$/.test(lastLine)))) {
            return true;
        }
        return false;
    }

    async function tryLocalModels(modelList) {
        for (const model of modelList) {
            if (!model || triedLocal.has(model)) continue;
            triedLocal.add(model);

            const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
            const timeoutMs = model.includes('lite') ? 15000 : 45000;

            for (let attempt = 0; attempt < 2; attempt++) {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), timeoutMs);
                try {
                    const response = await fetch(url, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'x-goog-api-key': GEMINI_API_KEY
                        },
                        signal: controller.signal,
                        body: JSON.stringify(requestBody)
                    });

                    if (response.ok) {
                        const data = await response.json();
                        const { text: reply, finishReason } = extractLocalGeminiReply(data);
                        if (reply && !isLocalReplyTruncated(reply, finishReason)) {
                            console.log(`[Melo AI - Local] Replied via model: ${model} (${finishReason})`);
                            return { ok: true, reply };
                        }
                        lastStatus = 502;
                        lastError = `Model ${model} returned incomplete reply (${finishReason})`;
                        console.warn(`[Melo AI - Local] ${lastError}; retrying/failing over...`);
                        if (attempt === 0) {
                            await new Promise(r => setTimeout(r, 300));
                            continue;
                        }
                        break;
                    } else {
                        const errData = await response.json().catch(() => ({}));
                        lastStatus = response.status;
                        lastError = errData?.error?.message || `HTTP status ${response.status}`;
                        console.warn(`[Melo AI - Local] Model ${model} failed (${response.status}): ${lastError}`);
                        if (response.status === 401 || response.status === 403) {
                            return { ok: false, fatal: true };
                        }
                        // Retry once quickly on transient 503 spike
                        if (response.status === 503 && attempt === 0) {
                            await new Promise(r => setTimeout(r, 700));
                            continue;
                        }
                        break;
                    }
                } catch (err) {
                    lastStatus = 504;
                    lastError = err.name === 'AbortError' ? `Model ${model} timed out` : err.message;
                    console.warn(`[Melo AI - Local] ${lastError}`);
                    break;
                } finally {
                    clearTimeout(timer);
                }
            }
        }
        return { ok: false, fatal: false };
    }

    const pass1 = await tryLocalModels(localModels);
    if (pass1.ok) return pass1.reply;

    // If primary models are temporarily busy (503/429), discover other active Gemini models on this key
    if (!pass1.fatal) {
        try {
            const listRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
                headers: { 'x-goog-api-key': GEMINI_API_KEY }
            });
            if (listRes.ok) {
                const listData = await listRes.json();
                const discovered = (listData.models || [])
                    .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
                    .map(m => (m.name || '').replace(/^models\//, ''))
                    .filter(n => n.includes('gemini') && !n.includes('embedding') && !n.includes('tts') && !n.includes('image') && !triedLocal.has(n));
                if (discovered.length > 0) {
                    const pass2 = await tryLocalModels(discovered.slice(0, 3));
                    if (pass2.ok) return pass2.reply;
                }
            }
        } catch (_) {}
    }

    // Graceful offline fallback on temporary 503/429/timeout spikes so Melo stays helpful
    if (!pass1.fatal && (lastStatus === 503 || lastStatus === 429 || lastStatus >= 500)) {
        console.warn("[Melo AI - Local] All Gemini models temporarily busy, using offline fallback.");
        return getMockMeloResponse(userPrompt);
    }

    console.error("[Melo AI - Local] Fatal error:", lastError);
    return currentLanguage === 'id'
        ? `Ups, Melo agak pusing! (Detail: ${lastError}). Coba periksa API Key di config.env.`
        : `Oops, Melo got a little dizzy! (Detail: ${lastError}). Please check your API Key in config.env.`;
}

// Handle Send message (with anti-double-send lock and guaranteed indicator cleanup)
let isMeloSending = false;

async function handleSendMessage() {
    if (!chatInput || isMeloSending) return;
    const text = chatInput.value.trim();
    if (!text) return;

    isMeloSending = true;
    if (chatSendBtn) chatSendBtn.disabled = true;

    // Clear input
    chatInput.value = '';

    // Append user message
    appendMessage('user', text);

    // Show typing indicator
    const indicator = showTypingIndicator();

    try {
        // Call Gemini API (Plan A -> Plan B -> Plan C)
        const reply = await askGemini(text);

        // Append Melo response
        appendMessage('melo', reply);

        // Save turn to conversation memory for follow-up context
        meloChatHistory.push({ role: 'user', text });
        meloChatHistory.push({ role: 'model', text: reply });
        if (meloChatHistory.length > MAX_CHAT_HISTORY_TURNS) {
            meloChatHistory.splice(0, meloChatHistory.length - MAX_CHAT_HISTORY_TURNS);
        }
    } catch (err) {
        console.warn("[Melo AI] Unexpected send error, using Plan C:", err);
        appendMessage('melo', getMockMeloResponse(text));
    } finally {
        if (indicator) indicator.remove();
        isMeloSending = false;
        if (chatSendBtn) chatSendBtn.disabled = false;
        if (chatInput) chatInput.focus();
    }
}

// Event Listeners for Chat Sending
if (chatSendBtn && chatInput) {
    chatSendBtn.addEventListener('click', handleSendMessage);
    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            handleSendMessage();
        }
    });
}



// ==========================================
// MOTIVATIONAL QUOTES SLIDESHOW BANNER ENGINE
// ==========================================
const MOTIVATIONAL_QUOTES = [
    {
        text_id: "Musik adalah singkatan dari emosi.",
        text_en: "Music is the shorthand of emotion.",
        author: "Leo Tolstoy"
    },
    {
        text_id: "Di mana kata-kata gagal, musik berbicara.",
        text_en: "Where words fail, music speaks.",
        author: "Hans Christian Andersen"
    },
    {
        text_id: "Musik di dalam jiwa dapat didengar oleh alam semesta.",
        text_en: "Music in the soul can be heard by the universe.",
        author: "Lao Tzu"
    },
    {
        text_id: "Satu-satunya kebenaran adalah musik.",
        text_en: "The only truth is music.",
        author: "Jack Kerouac"
    },
    {
        text_id: "Tanpa musik, hidup akan menjadi suatu kesalahan.",
        text_en: "Without music, life would be a mistake.",
        author: "Friedrich Nietzsche"
    },
    {
        text_id: "Musik menyembuhkan jiwa dari debu kehidupan sehari-hari.",
        text_en: "Music washes away from the soul the dust of everyday life.",
        author: "Berthold Auerbach"
    },
    {
        text_id: "Latihan membuat sempurna. Teruslah memetik dawai gitarmu!",
        text_en: "Practice makes perfect. Keep strumming your guitar strings!",
        author: "Melo"
    }
];

let currentSlideIndex = 0;
let quoteIntervalId = null;

function initQuotesSlideshow() {
    const slides = document.querySelectorAll('.motivation-slideshow-banner .slide');
    const quoteTextElem = document.getElementById('quote-text');
    const quoteAuthorElem = document.getElementById('quote-author');
    
    if (slides.length === 0 || !quoteTextElem || !quoteAuthorElem) return;

    // Set initial quote
    updateQuote(currentLanguage);

    // Clear any existing interval
    if (quoteIntervalId) clearInterval(quoteIntervalId);

    // Start interval
    quoteIntervalId = setInterval(() => {
        // Switch slide
        slides[currentSlideIndex].classList.remove('active');
        currentSlideIndex = (currentSlideIndex + 1) % slides.length;
        slides[currentSlideIndex].classList.add('active');

        // Switch quote
        const randomQuote = MOTIVATIONAL_QUOTES[Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length)];
        quoteTextElem.style.opacity = 0;
        quoteAuthorElem.style.opacity = 0;

        setTimeout(() => {
            quoteTextElem.innerText = currentLanguage === 'id' ? randomQuote.text_id : randomQuote.text_en;
            quoteAuthorElem.innerText = `- ${randomQuote.author}`;
            quoteTextElem.style.opacity = 1;
            quoteAuthorElem.style.opacity = 1;
        }, 500);

    }, 4000); // changes every 4 seconds
}

function updateQuote(lang) {
    const quoteTextElem = document.getElementById('quote-text');
    const quoteAuthorElem = document.getElementById('quote-author');
    if (!quoteTextElem || !quoteAuthorElem) return;

    // Find the quote that matches current text or pick a default one
    const currentText = quoteTextElem.innerText;
    let matchingQuote = MOTIVATIONAL_QUOTES.find(q => q.text_id === currentText || q.text_en === currentText);
    
    if (!matchingQuote) {
        matchingQuote = MOTIVATIONAL_QUOTES[0];
    }
    
    quoteTextElem.innerText = lang === 'id' ? matchingQuote.text_id : matchingQuote.text_en;
    quoteAuthorElem.innerText = `- ${matchingQuote.author}`;
}

// Initialize slideshow
initQuotesSlideshow();

// Run once on load to apply saved language (safely at bottom after all slideshow assets are ready)
applyLanguage(currentLanguage);





/* =====================================================================
   NEW FEATURES IMPLEMENTATION:
   1. CHORD SHAPE QUIZ (VISUAL RECOGNITION)
   2. STRUMMING PATTERN VISUALIZER & GUIDE
   3. CHORD PROGRESSION JAM LOOPER
   ===================================================================== */

// --- 1. CHORD SHAPE QUIZ STATE & LOGIC ---
const shapePanel = document.getElementById('shape-panel');
const shapeViewStart = document.getElementById('shape-view-start');
const shapeViewQuiz = document.getElementById('shape-view-quiz');
const shapeViewSummary = document.getElementById('shape-view-summary');
const shapeQuizSvg = document.getElementById('shape-quiz-svg');
const shapeOptionsGrid = document.getElementById('shape-options-grid');
const shapeQuestionNum = document.getElementById('shape-question-num');
const shapeScoreNum = document.getElementById('shape-score-num');
const shapeProgressBar = document.getElementById('shape-progress-bar');
const shapeMeloImg = document.getElementById('shape-melo-img');
const shapeMeloText = document.getElementById('shape-melo-text');
const shapeQuizActions = document.getElementById('shape-quiz-actions');
const shapeFinalScore = document.getElementById('shape-final-score');
const shapeFinalComment = document.getElementById('shape-final-comment');
const btnShapeStart = document.getElementById('btn-shape-start');
const btnShapeNext = document.getElementById('btn-shape-next');
const btnShapeRestart = document.getElementById('btn-shape-restart');
const btnShapeHome = document.getElementById('btn-shape-home');

let shapeQuizActive = false;
let shapeCurrentQuestion = 0;
let shapeTotalQuestions = 5;
let shapeScore = 0;
let shapeAnswered = false;
let shapeCurrentChordKey = "";
let shapeSelectedDifficulty = "easy";
let shapeActivePool = [];
let shapeQuizChordsList = [];

function initShapeQuiz() {
    shapeQuizActive = false;
    shapeCurrentQuestion = 0;
    shapeScore = 0;
    shapeAnswered = false;
    shapeSelectedDifficulty = 'easy';

    const diffButtons = document.querySelectorAll('.btn-diff-shape');
    diffButtons.forEach(btn => {
        if (btn.getAttribute('data-difficulty') === 'easy') {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    if (shapeViewStart) shapeViewStart.classList.remove('hidden');
    if (shapeViewQuiz) shapeViewQuiz.classList.add('hidden');
    if (shapeViewSummary) shapeViewSummary.classList.add('hidden');

    if (shapeMeloText && TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage].shape_mascot_ready) {
        shapeMeloText.innerText = TRANSLATIONS[currentLanguage].shape_mascot_ready;
    }
    if (shapeMeloImg) shapeMeloImg.src = "assets/mascot/MELO-THINKING.png";
}

function startShapeQuiz() {
    initAudio();
    shapeQuizActive = true;
    shapeCurrentQuestion = 1;
    shapeScore = 0;

    if (shapeSelectedDifficulty === 'easy') {
        shapeActivePool = [...EAR_POOLS.easy];
    } else if (shapeSelectedDifficulty === 'medium') {
        shapeActivePool = [...EAR_POOLS.medium];
    } else {
        shapeActivePool = Object.keys(CHORDS_DB);
    }

    const shuffled = [...shapeActivePool].sort(() => 0.5 - Math.random());
    shapeQuizChordsList = shuffled.slice(0, 5);

    if (shapeViewStart) shapeViewStart.classList.add('hidden');
    if (shapeViewQuiz) shapeViewQuiz.classList.remove('hidden');
    if (shapeViewSummary) shapeViewSummary.classList.add('hidden');

    generateShapeQuestion();
}

function generateShapeQuestion() {
    shapeAnswered = false;
    if (shapeQuizActions) shapeQuizActions.classList.add('hidden');

    if (shapeMeloText && TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage].shape_mascot_ready) {
        shapeMeloText.innerText = TRANSLATIONS[currentLanguage].shape_mascot_ready;
    }
    if (shapeMeloImg) shapeMeloImg.src = "assets/mascot/MELO-THINKING.png";

    if (shapeQuestionNum) shapeQuestionNum.innerText = shapeCurrentQuestion;
    if (shapeScoreNum) shapeScoreNum.innerText = shapeScore;

    const progressPercent = (shapeCurrentQuestion / shapeTotalQuestions) * 100;
    if (shapeProgressBar) shapeProgressBar.style.width = `${progressPercent}%`;

    shapeCurrentChordKey = shapeQuizChordsList[shapeCurrentQuestion - 1];
    const chord = CHORDS_DB[shapeCurrentChordKey];

    if (chord && shapeQuizSvg) {
        drawChordDiagram(chord, shapeQuizSvg);
    }

    let distractorSource = shapeActivePool.filter(k => k !== shapeCurrentChordKey);
    if (distractorSource.length < 3) {
        distractorSource = Object.keys(CHORDS_DB).filter(k => k !== shapeCurrentChordKey);
    }
    const shuffledPool = distractorSource.sort(() => 0.5 - Math.random());
    const distractors = shuffledPool.slice(0, 3);
    const options = [shapeCurrentChordKey, ...distractors].sort(() => 0.5 - Math.random());

    if (shapeOptionsGrid) {
        shapeOptionsGrid.innerHTML = '';
        options.forEach(chordKey => {
            const optBtn = document.createElement('button');
            optBtn.className = 'ear-option-btn';
            optBtn.innerText = CHORDS_DB[chordKey] ? CHORDS_DB[chordKey].name : chordKey;
            optBtn.setAttribute('data-chord', chordKey);

            optBtn.addEventListener('click', () => {
                handleShapeAnswer(chordKey, optBtn);
            });

            shapeOptionsGrid.appendChild(optBtn);
        });
    }
}

function handleShapeAnswer(selectedChordKey, clickedBtn) {
    if (shapeAnswered) return;
    shapeAnswered = true;

    const allBtns = shapeOptionsGrid.querySelectorAll('.ear-option-btn');
    allBtns.forEach(btn => btn.disabled = true);

    const isCorrect = (selectedChordKey === shapeCurrentChordKey);

    const chord = CHORDS_DB[shapeCurrentChordKey];
    if (chord) {
        playChordStrum(chord.frets, false);
    }

    if (isCorrect) {
        shapeScore++;
        clickedBtn.classList.add('correct');
        if (shapeMeloText && TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage].shape_mascot_correct) {
            shapeMeloText.innerText = TRANSLATIONS[currentLanguage].shape_mascot_correct;
        }
        if (shapeMeloImg) shapeMeloImg.src = "assets/mascot/MELO-CLAPPING.png";
    } else {
        clickedBtn.classList.add('incorrect');
        allBtns.forEach(btn => {
            if (btn.getAttribute('data-chord') === shapeCurrentChordKey) {
                btn.classList.add('correct');
            }
        });
        if (shapeMeloText && TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage].shape_mascot_incorrect) {
            shapeMeloText.innerText = TRANSLATIONS[currentLanguage].shape_mascot_incorrect;
        }
        if (shapeMeloImg) shapeMeloImg.src = "assets/mascot/MELO-THINKING.png";
    }

    if (shapeScoreNum) shapeScoreNum.innerText = shapeScore;
    if (shapeQuizActions) shapeQuizActions.classList.remove('hidden');
}

function nextShapeQuestion() {
    if (shapeCurrentQuestion < shapeTotalQuestions) {
        shapeCurrentQuestion++;
        generateShapeQuestion();
    } else {
        endShapeQuiz();
    }
}

function endShapeQuiz() {
    shapeQuizActive = false;
    if (shapeViewQuiz) shapeViewQuiz.classList.add('hidden');
    if (shapeViewSummary) shapeViewSummary.classList.remove('hidden');

    if (shapeFinalScore) shapeFinalScore.innerText = shapeScore;

    if (shapeFinalComment) {
        const trans = TRANSLATIONS[currentLanguage] || {};
        if (shapeScore === 5) {
            shapeFinalComment.innerText = trans.shape_comment_perfect || "Visual memory kamu luar biasa! Sempurna!";
        } else if (shapeScore >= 3) {
            shapeFinalComment.innerText = trans.shape_comment_great || "Hebat sekali! Penglihatanmu sangat teliti!";
        } else {
            shapeFinalComment.innerText = trans.shape_comment_good || "Bagus! Terus berlatih agar semakin refleks!";
        }
    }
}

// Mode Switcher Listeners
const btnTabEar = document.getElementById('btn-tab-ear');
const btnTabShape = document.getElementById('btn-tab-shape');

if (btnTabEar && btnTabShape) {
    btnTabEar.addEventListener('click', () => {
        btnTabEar.classList.add('active');
        btnTabShape.classList.remove('active');
        const ep = document.getElementById('ear-panel');
        if (ep) ep.classList.remove('hidden');
        if (shapePanel) shapePanel.classList.add('hidden');
    });

    btnTabShape.addEventListener('click', () => {
        btnTabShape.classList.add('active');
        btnTabEar.classList.remove('active');
        const ep = document.getElementById('ear-panel');
        if (ep) ep.classList.add('hidden');
        if (shapePanel) {
            shapePanel.classList.remove('hidden');
            initShapeQuiz();
        }
    });
}

document.querySelectorAll('.btn-diff-shape').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.btn-diff-shape').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        shapeSelectedDifficulty = btn.getAttribute('data-difficulty');
    });
});

if (btnShapeStart) btnShapeStart.addEventListener('click', startShapeQuiz);
if (btnShapeNext) btnShapeNext.addEventListener('click', nextShapeQuestion);
if (btnShapeRestart) btnShapeRestart.addEventListener('click', () => { initShapeQuiz(); startShapeQuiz(); });
if (btnShapeHome) btnShapeHome.addEventListener('click', () => switchSection('dashboard'));


// --- 2. STRUMMING PATTERN VISUALIZER & GUIDE ---
const STRUM_PATTERNS = {
    island: {
        name: "Island Strum",
        subbeats: ['1', '&', '2', '&', '3', '&', '4', '&'],
        arrows: ['down', 'rest', 'down', 'up', 'rest', 'up', 'down', 'up'],
        tipKey: 'strum_tip_island'
    },
    pop: {
        name: "Pop / Folk Basic",
        subbeats: ['1', '&', '2', '&', '3', '&', '4', '&'],
        arrows: ['down', 'rest', 'down', 'rest', 'down', 'up', 'down', 'up'],
        tipKey: 'strum_tip_pop'
    },
    ballad: {
        name: "Campfire Ballad",
        subbeats: ['1', '&', '2', '&', '3', '&', '4', '&'],
        arrows: ['down', 'rest', 'down', 'up', 'rest', 'rest', 'down', 'up'],
        tipKey: 'strum_tip_ballad'
    },
    waltz: {
        name: "3/4 Waltz Folk",
        subbeats: ['1', '&', '2', '&', '3', '&'],
        arrows: ['down', 'rest', 'down', 'up', 'down', 'up'],
        tipKey: 'strum_tip_waltz'
    },
    steady: {
        name: "Steady 4 Down",
        subbeats: ['1', '&', '2', '&', '3', '&', '4', '&'],
        arrows: ['down', 'rest', 'down', 'rest', 'down', 'rest', 'down', 'rest'],
        tipKey: 'strum_tip_steady'
    }
};

let currentStrumPattern = 'island';
const strumPatternSelect = document.getElementById('strum-pattern-select');
const strumArrowsContainer = document.getElementById('strum-arrows-container');
const strumTipsText = document.getElementById('strum-tips-text');

function renderStrummingArrows() {
    if (!strumArrowsContainer) return;
    strumArrowsContainer.innerHTML = '';
    const pat = STRUM_PATTERNS[currentStrumPattern];
    if (!pat) return;

    pat.subbeats.forEach((subbeat, idx) => {
        const arrowType = pat.arrows[idx];
        const card = document.createElement('div');
        card.className = `strum-arrow-card ${arrowType}`;
        card.setAttribute('data-subbeat-idx', idx);

        let symbol = '—';
        if (arrowType === 'down') symbol = '↓';
        else if (arrowType === 'up') symbol = '↑';

        card.innerHTML = `
            <span class="strum-arrow-symbol">${symbol}</span>
            <span class="strum-subbeat-label">${subbeat}</span>
        `;
        strumArrowsContainer.appendChild(card);
    });

    if (strumTipsText && TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage][pat.tipKey]) {
        strumTipsText.innerText = TRANSLATIONS[currentLanguage][pat.tipKey];
    }
}

if (strumPatternSelect) {
    strumPatternSelect.addEventListener('change', (e) => {
        currentStrumPattern = e.target.value;
        renderStrummingArrows();
    });
}

function updateStrummingAnimation(beatIndex, totalBeats) {
    if (!strumArrowsContainer) return;
    const cards = strumArrowsContainer.querySelectorAll('.strum-arrow-card');
    cards.forEach(c => c.classList.remove('active'));

    const pat = STRUM_PATTERNS[currentStrumPattern];
    if (!pat) return;

    const subbeatIdx = (beatIndex * 2) % pat.arrows.length;
    const activeCard = strumArrowsContainer.querySelector(`[data-subbeat-idx="${subbeatIdx}"]`);
    if (activeCard) {
        activeCard.classList.add('active');
        const bpm = parseInt(metroBpmRange ? metroBpmRange.value : 120);
        const halfBeatMs = (60.0 / bpm * 0.5) * 1000;
        setTimeout(() => {
            if (metroPlaying) {
                cards.forEach(c => c.classList.remove('active'));
                const andCard = strumArrowsContainer.querySelector(`[data-subbeat-idx="${subbeatIdx + 1}"]`);
                if (andCard) andCard.classList.add('active');
            }
        }, halfBeatMs);
    }
}


// --- 3. CHORD PROGRESSION JAM LOOPER ---
const LOOPER_PRESETS = {
    'pop-4chord': ['C', 'G', 'Am', 'F'],
    'doowop': ['G', 'Em', 'C', 'D'],
    'emotional': ['Am', 'F', 'C', 'G'],
    'rock-campfire': ['Em', 'G', 'D', 'C'],
    'warm-jazz': ['Cmaj7', 'Am7', 'Dm7', 'G7']
};

let looperCurrentPreset = 'pop-4chord';
let looperChords = ['C', 'G', 'Am', 'F'];
let looperPlaying = false;
let looperTimer = null;
let looperCurrentChordIdx = 0;
let looperCurrentBeat = 0;
let looperBpm = 80;
let looperStyle = 'strum';

const looperPresetSelect = document.getElementById('looper-preset-select');
const looperChordsTimeline = document.getElementById('looper-chords-timeline');
const btnLooperToggle = document.getElementById('btn-looper-toggle');
const btnLooperReset = document.getElementById('btn-looper-reset');
const looperTempoSlider = document.getElementById('looper-tempo-slider');
const looperBpmVal = document.getElementById('looper-bpm-val');
const looperStyleSelect = document.getElementById('looper-style-select');

function renderLooperChords() {
    if (!looperChordsTimeline) return;
    looperChordsTimeline.innerHTML = '';

    looperChords.forEach((chordKey, idx) => {
        const chord = CHORDS_DB[chordKey] || { name: chordKey, mood_id: '', mood_en: '' };
        const card = document.createElement('div');
        card.className = `looper-chord-card ${idx === 0 && looperPlaying ? 'active' : ''}`;
        card.setAttribute('data-chord-idx', idx);

        const moodText = currentLanguage === 'id' ? (chord.mood_id || '') : (chord.mood_en || '');

        card.innerHTML = `
            <span class="chord-bar-badge">BAR ${idx + 1}</span>
            <div class="looper-chord-name">${chordKey}</div>
            <div class="looper-chord-mood">${moodText}</div>
            <div class="looper-beat-dots">
                <div class="looper-beat-dot" data-beat="0"></div>
                <div class="looper-beat-dot" data-beat="1"></div>
                <div class="looper-beat-dot" data-beat="2"></div>
                <div class="looper-beat-dot" data-beat="3"></div>
            </div>
        `;
        looperChordsTimeline.appendChild(card);
    });
}

function startLooper() {
    initAudio();
    looperPlaying = true;
    looperCurrentChordIdx = 0;
    looperCurrentBeat = 0;

    if (btnLooperToggle) {
        btnLooperToggle.innerText = (TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage].looper_btn_stop) || "Hentikan Loop ⏹";
        btnLooperToggle.className = "btn btn-secondary btn-lg";
    }

    tickLooper();
    scheduleNextLooperBeat();
}

function stopLooper() {
    looperPlaying = false;
    if (looperTimer) {
        clearTimeout(looperTimer);
        looperTimer = null;
    }

    if (btnLooperToggle) {
        btnLooperToggle.innerText = (TRANSLATIONS[currentLanguage] && TRANSLATIONS[currentLanguage].looper_btn_start) || "Mulai Putar Loop ▶";
        btnLooperToggle.className = "btn btn-primary btn-lg";
    }

    if (looperChordsTimeline) {
        const cards = looperChordsTimeline.querySelectorAll('.looper-chord-card');
        cards.forEach(c => c.classList.remove('active'));
        const dots = looperChordsTimeline.querySelectorAll('.looper-beat-dot');
        dots.forEach(d => d.classList.remove('active'));
    }
}

function scheduleNextLooperBeat() {
    if (!looperPlaying) return;
    const beatIntervalMs = (60.0 / looperBpm) * 1000;
    looperTimer = setTimeout(() => {
        looperCurrentBeat++;
        if (looperCurrentBeat >= 4) {
            looperCurrentBeat = 0;
            looperCurrentChordIdx = (looperCurrentChordIdx + 1) % looperChords.length;
        }
        tickLooper();
        scheduleNextLooperBeat();
    }, beatIntervalMs);
}

function tickLooper() {
    if (!looperPlaying) return;

    const currentChordKey = looperChords[looperCurrentChordIdx];
    const chord = CHORDS_DB[currentChordKey];

    if (looperCurrentBeat === 0) {
        if (chord) {
            const isArp = (looperStyle === 'arpeggio');
            playChordStrum(chord.frets, isArp, isArp ? 0.08 : 0.04);
        }

        const fretSelect = document.getElementById('fretboard-chord-select');
        if (fretSelect && CHORDS_DB[currentChordKey]) {
            fretSelect.value = currentChordKey;
            if (typeof highlightFretboardChord === 'function') {
                highlightFretboardChord(currentChordKey);
            }
        }
    }

    if (looperChordsTimeline) {
        const cards = looperChordsTimeline.querySelectorAll('.looper-chord-card');
        cards.forEach((card, idx) => {
            if (idx === looperCurrentChordIdx) {
                card.classList.add('active');
                const dots = card.querySelectorAll('.looper-beat-dot');
                dots.forEach((dot, bIdx) => {
                    if (bIdx === looperCurrentBeat) {
                        dot.classList.add('active');
                    } else {
                        dot.classList.remove('active');
                    }
                });
            } else {
                card.classList.remove('active');
                const dots = card.querySelectorAll('.looper-beat-dot');
                dots.forEach(d => d.classList.remove('active'));
            }
        });
    }
}

if (btnLooperToggle) {
    btnLooperToggle.addEventListener('click', () => {
        if (looperPlaying) {
            stopLooper();
        } else {
            startLooper();
        }
    });
}

if (btnLooperReset) {
    btnLooperReset.addEventListener('click', () => {
        stopLooper();
        looperCurrentChordIdx = 0;
        looperCurrentBeat = 0;
        renderLooperChords();
    });
}

if (looperTempoSlider) {
    looperTempoSlider.addEventListener('input', (e) => {
        looperBpm = parseInt(e.target.value);
        if (looperBpmVal) looperBpmVal.innerText = looperBpm;
    });
}

if (looperStyleSelect) {
    looperStyleSelect.addEventListener('change', (e) => {
        looperStyle = e.target.value;
    });
}

if (looperPresetSelect) {
    looperPresetSelect.addEventListener('change', (e) => {
        looperCurrentPreset = e.target.value;
        if (LOOPER_PRESETS[looperCurrentPreset]) {
            looperChords = [...LOOPER_PRESETS[looperCurrentPreset]];
        }
        stopLooper();
        renderLooperChords();
    });
}

renderStrummingArrows();
renderLooperChords();
