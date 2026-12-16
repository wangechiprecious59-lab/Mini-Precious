// 1. YOUR FIREBASE CONFIGURATION (100% Free Spark Plan)
const firebaseConfig = {
  apiKey: "AIzaSyC6UTKRZHTAqqsSAOFWQ-9V1U_9iJiaQWw",
  authDomain: "mini-precious" + ".firebaseapp.com",
  projectId: "mini-precious",
  messagingSenderId: "413746952927",
  appId: "1:413746952927:web:861683689a6a78d46ac76a"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

let currentUser = null;
let mediaRecorder = null;
let audioChunks = [];
let userPreferences = { loves: "", dislikes: "", alarmTime: "06:30" };

// 2. AUTHENTICATION & STARTUP
auth.onAuthStateChanged(user => {
  if (user) {
    currentUser = user;
    document.getElementById('login-screen').classList.remove('active');
    document.getElementById('app-screen').classList.add('active');
    loadAllData();
    startAlarmWatcher();
  } else {
    currentUser = null;
    document.getElementById('app-screen').classList.remove('active');
    document.getElementById('login-screen').classList.add('active');
  }
});

function loginUser() {
  const email = document.getElementById('login-email').value;
  const pass = document.getElementById('login-password').value;
  auth.signInWithEmailAndPassword(email, pass)
    .catch(err => document.getElementById('login-error').innerText = err.message);
}

function logoutUser() {
  auth.signOut();
}

function openSection(sectionId) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  const target = document.getElementById('sec-' + sectionId);
  if (target) target.classList.add('active');
}

// 3. ADMIN CONTROL CENTER & MORNING WORD
function saveAdminSettings() {
  const settings = {
    alarmTime: document.getElementById('alarm-time').value,
    loves: document.getElementById('user-loves').value,
    dislikes: document.getElementById('user-dislikes').value,
    verse: document.getElementById('admin-verse').value,
    lesson: document.getElementById('admin-lesson').value
  };
  db.collection('users').doc(currentUser.uid).set({ settings }, { merge: true }).then(() => {
    alert("✅ Admin settings saved!");
    loadAdminSettings();
  });
}

function loadAdminSettings() {
  db.collection('users').doc(currentUser.uid).get().then(doc => {
    if (doc.exists && doc.data().settings) {
      const s = doc.data().settings;
      userPreferences = s;
      if (s.alarmTime) document.getElementById('alarm-time').value = s.alarmTime;
      if (s.loves) document.getElementById('user-loves').value = s.loves;
      if (s.dislikes) document.getElementById('user-dislikes').value = s.dislikes;
      if (s.verse) document.getElementById('daily-verse').innerText = s.verse;
      if (s.lesson) document.getElementById('verse-lesson').innerHTML = `<strong>What it teaches you:</strong> ${s.lesson}`;
    }
  });
}

// 4. MORNING ALARM & ANTI-IDLENESS REMINDER
function startAlarmWatcher() {
  if ("Notification" in window && Notification.permission !== "granted") {
    Notification.requestPermission();
  }
  setInterval(() => {
    const now = new Date();
    const currentHM = now.toTimeString().slice(0, 5);
    if (currentHM === userPreferences.alarmTime && now.getSeconds() === 0) {
      alert("🌅 Good Morning! Rise and shine—you have dreams to fulfill today! Read your verse and pray.");
      if (Notification.permission === "granted") {
        new Notification("🌅 Morning Sanctuary Alarm", { body: "Don't stay idle—check your daily verse and goals!" });
      }
    }
  }, 1000);
}

// 5. PRAYER VOICE NOTES (Saved Free in Firestore — Keep VNs under 45 seconds)
async function toggleRecording() {
  const btn = document.getElementById('record-btn');
  if (!mediaRecorder || mediaRecorder.state === "inactive") {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream, { audioBitsPerSecond: 16000 });
    audioChunks = [];
    mediaRecorder.ondataavailable = e => audioChunks.push(e.data);
    mediaRecorder.onstop = () => {
      const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);
      reader.onloadend = async () => {
        const base64Audio = reader.result;
        if (base64Audio.length > 900000) {
          alert("⚠️ Prayer VN is too long for free storage. Keep each recording under 45 seconds!");
          return;
        }
        await db.collection('users').doc(currentUser.uid).collection('prayers').add({
          audioData: base64Audio,
          createdAt: new Date().toLocaleString()
        });
        loadPrayers();
      };
    };
    mediaRecorder.start();
    btn.innerText = "⏹️ Stop & Save Prayer VN";
  } else {
    mediaRecorder.stop();
    btn.innerText = "🎙️ Start Recording Prayer";
  }
}

function loadPrayers() {
  db.collection('users').doc(currentUser.uid).collection('prayers').orderBy('createdAt', 'desc').get().then(snap => {
    const list = document.getElementById('prayer-list');
    list.innerHTML = "";
    snap.forEach(doc => {
      const d = doc.data();
      list.innerHTML += `<li>🙏 ${d.createdAt}<br><audio controls src="${d.audioData}"></audio></li>`;
    });
  });
}

// 6. MONEY & SAVINGS CALCULATOR
function addTransaction() {
  const desc = document.getElementById('tx-desc').value;
  const amount = parseFloat(document.getElementById('tx-amount').value);
  const type = document.getElementById('tx-type').value;
  if (!desc || isNaN(amount)) return;

  db.collection('users').doc(currentUser.uid).collection('transactions').add({
    desc, amount, type, date: new Date().toLocaleDateString()
  }).then(() => {
    document.getElementById('tx-desc').value = "";
    document.getElementById('tx-amount').value = "";
    loadTransactions();
  });
}

function loadTransactions() {
  db.collection('users').doc(currentUser.uid).collection('transactions').get().then(snap => {
    let saved = 0, spent = 0;
    const list = document.getElementById('tx-list');
    list.innerHTML = "";
    snap.forEach(doc => {
      const t = doc.data();
      if (t.type === 'save') saved += t.amount;
      else spent += t.amount;
      list.innerHTML += `<li>${t.type === 'save' ? '➕' : '➖'} ${t.desc}: <strong>KES ${t.amount}</strong> (${t.date})</li>`;
    });
    document.getElementById('total-saved').innerText = `KES ${saved}`;
    document.getElementById('total-spent').innerText = `KES ${spent}`;
  });
}

// 7. MONTHLY PERIOD TRACKER
function savePeriod() {
  const dateVal = document.getElementById('period-date').value;
  if (!dateVal) return;
  db.collection('users').doc(currentUser.uid).set({ lastPeriod: dateVal }, { merge: true }).then(loadPeriod);
}

function loadPeriod() {
  db.collection('users').doc(currentUser.uid).get().then(doc => {
    if (doc.exists && doc.data().lastPeriod) {
      const last = new Date(doc.data().lastPeriod);
      const next = new Date(last);
      next.setDate(last.getDate() + 28);
      document.getElementById('period-prediction').innerHTML = `🌸 Last cycle started: <strong>${last.toDateString()}</strong><br>📅 Estimated next cycle: <strong>${next.toDateString()}</strong>`;
    }
  });
}

// 8. DREAMS, HABITS, LIFESTYLE & VIDEOS
function addDream() {
  const text = document.getElementById('dream-input').value;
  if (!text) return;
  db.collection('users').doc(currentUser.uid).collection('dreams').add({ text }).then(() => {
    document.getElementById('dream-input').value = "";
    loadDreams();
  });
}

function loadDreams() {
  db.collection('users').doc(currentUser.uid).collection('dreams').get().then(snap => {
    const list = document.getElementById('dream-list');
    list.innerHTML = "";
    snap.forEach(doc => list.innerHTML += `<li>🚀 ${doc.data().text}</li>`);
  });
}

function saveReflection() {
  const text = document.getElementById('reflection-text').value;
  db.collection('users').doc(currentUser.uid).collection('reflections').add({
    text, date: new Date().toLocaleDateString()
  }).then(() => alert("📅 Reflection saved!"));
}

function addLifeItem() {
  const cat = document.getElementById('life-category').value;
  const item = document.getElementById('life-item').value;
  if (!item) return;
  db.collection('users').doc(currentUser.uid).collection('lifestyle').add({ cat, item }).then(() => {
    document.getElementById('life-item').value = "";
    loadLifeItems();
  });
}

function loadLifeItems() {
  db.collection('users').doc(currentUser.uid).collection('lifestyle').get().then(snap => {
    const list = document.getElementById('life-list');
    list.innerHTML = "";
    snap.forEach(doc => {
      const d = doc.data();
      const icon = d.cat === 'eat' ? '🍽️' : d.cat === 'fun' ? '🎡' : '💼';
      list.innerHTML += `<li>${icon} ${d.item}</li>`;
    });
  });
}

function saveVideo() {
  const url = document.getElementById('video-url').value;
  if (!url) return;
  db.collection('users').doc(currentUser.uid).collection('videos').add({ url }).then(() => {
    document.getElementById('video-url').value = "";
    loadVideos();
  });
}

function loadVideos() {
  db.collection('users').doc(currentUser.uid).collection('videos').get().then(snap => {
    const list = document.getElementById('video-list');
    list.innerHTML = "";
    snap.forEach(doc => list.innerHTML += `<li>💃 <a href="${doc.data().url}" target="_blank">Watch Saved Clip</a></li>`);
  });
}

// 9. ASK & ANSWER ASSISTANT
function askQuestion() {
  const q = document.getElementById('ask-input').value.trim();
  if (!q) return;
  const ansBox = document.getElementById('ask-answer');
  ansBox.innerHTML = `<p style="margin-top:10px; padding:10px; background:white; border-radius:8px;">
    💡 <strong>Guidance for you:</strong> Remember your goals and what you love (${userPreferences.loves || 'growing every day'}). Break "${q}" down into one small action you can complete today so you never stay idle!
  </p>`;
}

function loadAllData() {
  loadAdminSettings();
  loadPrayers();
  loadTransactions();
