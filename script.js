// === Elements
const display = document.getElementById('display');
const startBtn = document.getElementById('startBtn');
const stopBtn = document.getElementById('stopBtn');
const resetBtn = document.getElementById('resetBtn');
const secondsInput = document.getElementById('secondsInput');
const presetBtns = document.querySelectorAll('.preset');
const endSoundSelect = document.getElementById('endSoundSelect');
const volSlider = document.getElementById('vol');
const darkToggle = document.getElementById('darkToggle');
const notifyToggle = document.getElementById('notifyToggle');

// Resume button may or may not exist in the HTML
const resumeBtn = document.getElementById('resumeBtn') || null;

// === Audio (place files in same folder)
const tickLoop = new Audio('tick-loop.mp3'); // looping ticking while running (non-preset)
tickLoop.loop = true;

const tickLast = new Audio('tick-last.mp3'); // short tick during last 3s

const endAudio = new Audio(endSoundSelect ? endSoundSelect.value : 'timer ending.mp3');

// NEW: audio that plays specifically when starting via a preset button
// Put "countdown timer.mp3" in the same folder
const presetAudio = new Audio('countdown timer.mp3');
presetAudio.loop = true;

// === State
let totalSeconds = parseInt(secondsInput.value, 10) || 10;
let remaining = totalSeconds;
let intervalId = null;
let isRunning = false;
let activePresetBtn = null; // track active preset for styling

// === Helpers
function formatTime(s){
  if(s >= 60){
    const m = Math.floor(s/60), sec = s%60;
    return `${m}:${sec.toString().padStart(2,'0')}`;
  }
  return String(s).padStart(2,'0');
}
function updateDisplay(){ display.textContent = formatTime(remaining); }
function setVolume(v){
  tickLoop.volume = v;
  tickLast.volume = v;
  endAudio.volume = v;
  presetAudio.volume = v;
}

// small helper to update resume button state safely
function setResumeButtonEnabled(enabled) {
  if (!resumeBtn) return;
  resumeBtn.disabled = !enabled;
  // optional visual tweak: add/remove 'disabled' CSS class (not required)
  if (enabled) resumeBtn.classList.remove('disabled');
  else resumeBtn.classList.add('disabled');
}

// === Volume / end sound handling
if (volSlider) {
  volSlider.addEventListener('input', e => setVolume(parseFloat(e.target.value)));
}
if (endSoundSelect) {
  endSoundSelect.addEventListener('change', ()=>{
    endAudio.pause();
    endAudio.currentTime = 0;
    endAudio.src = endSoundSelect.value;
    endAudio.load();
    endAudio.volume = volSlider ? volSlider.value : 0.8;
  });
}

// === Dark mode
if (darkToggle) {
  darkToggle.addEventListener('change', (e)=>{
    if(e.target.checked) document.documentElement.setAttribute('data-theme','dark');
    else document.documentElement.removeAttribute('data-theme');
  });
}

// === Presets
presetBtns.forEach((btn, idx) => {
  btn.addEventListener('click', ()=>{
    // mark active visually
    if(activePresetBtn) activePresetBtn.classList.remove('active');
    btn.classList.add('active');
    activePresetBtn = btn;

    const s = parseInt(btn.dataset.seconds,10);
    secondsInput.value = s;

    // start instantly and indicate fromPreset = true so presetAudio plays
    startTimer(s, { fromPreset: true });
  });

  // On first load, mark the first preset as selected (but don't auto-start)
  if(idx === 0) {
    // apply initial preset value to input & mark active
    secondsInput.value = btn.dataset.seconds;
    btn.classList.add('active');
    activePresetBtn = btn;
    remaining = parseInt(btn.dataset.seconds, 10) || remaining;
  }
});

// === Start / Stop / Reset
startBtn.addEventListener('click', () => {
  const s = parseInt(secondsInput.value, 10);
  if (!s || s <= 0) return alert("Enter a positive number of seconds");

  // Case 1 → Timer fully finished or new entry → Start fresh
  if (!isRunning && remaining <= 0) {
    startTimer(s, { fromPreset: false });
    return;
  }

  // Case 2 → User changed the input while paused → Start fresh
  if (!isRunning && remaining !== s) {
    startTimer(s, { fromPreset: false });
    return;
  }

  // Case 3 → Timer paused → Resume instead of restarting
  if (!isRunning) {
    resumeTimer();
    return;
  }
});

stopBtn.addEventListener('click', pauseTimer);
resetBtn.addEventListener('click', resetTimer);
if (resumeBtn) resumeBtn.addEventListener('click', resumeTimer); // wire resume button if present

// === Notification permission helper
function maybeRequestNotification(){
  if(!("Notification" in window)) return;
  if(Notification.permission === 'default') Notification.requestPermission();
}
if (notifyToggle) {
  notifyToggle.addEventListener('change', (e)=>{
    if(e.target.checked) maybeRequestNotification();
  });
}

// === Timer core
// second param is options: { fromPreset: boolean }
function startTimer(startSeconds, options = { fromPreset: false }){
  const fromPreset = !!options.fromPreset;

  totalSeconds = parseInt(startSeconds,10) || totalSeconds;
  remaining = parseInt(startSeconds,10) || remaining || totalSeconds;
  clearInterval(intervalId);

  setVolume(parseFloat(volSlider ? volSlider.value : 0.8));

  // If this start was triggered by a preset button -> play presetAudio (loop)
  // Otherwise play the regular tick loop audio
  try {
    // stop both audios first to avoid overlap
    tickLoop.pause(); tickLoop.currentTime = 0;
    presetAudio.pause(); presetAudio.currentTime = 0;

    if(fromPreset) {
      // attempt to play preset audio
      presetAudio.currentTime = 0;
      presetAudio.play().catch(()=>{/* autoplay blocked until user interacts - ok */});
    } else {
      tickLoop.currentTime = 0;
      tickLoop.play().catch(()=>{/* autoplay blocked - ok */});
    }
  } catch(e){
    // ignore play errors (autoplay policies)
  }

  isRunning = true;
  // while running, disable resume (can't resume when running)
  setResumeButtonEnabled(false);

  updateDisplay();

  intervalId = setInterval(()=>{
    remaining--;
    // last 3 seconds: play tickLast each second (0 excluded)
    if(remaining > 0 && remaining <= 3){
      try {
        tickLast.currentTime = 0;
        tickLast.play().catch(()=>{});
      } catch(e){}
    }

    if(remaining <= 0){
      clearInterval(intervalId);
      isRunning = false;
      remaining = 0;
      updateDisplay();
      try { 
        tickLoop.pause(); tickLoop.currentTime = 0;
        presetAudio.pause(); presetAudio.currentTime = 0;
      } catch(e){}
      // play end sound
      try { endAudio.currentTime = 0; endAudio.play().catch(()=>{}); } catch(e){}
      // send notification if allowed and enabled
      if(notifyToggle && notifyToggle.checked && "Notification" in window && Notification.permission === "granted"){
        new Notification("Timer finished!", { body: "Your countdown ended.", silent: false });
      }
      // no resume available after finish
      setResumeButtonEnabled(false);
    } else {
      updateDisplay();
    }
  }, 1000);
}

function pauseTimer(){
  if(!isRunning) return;
  clearInterval(intervalId);
  isRunning = false;
  try { 
    tickLoop.pause();
    presetAudio.pause();
  } catch(e){}
  // enable resume when paused
  setResumeButtonEnabled(true);
}

function resumeTimer() {
  if (isRunning || remaining <= 0) return;

  // Determine if we should resume presetAudio or tickLoop
  const isPresetActive =
    activePresetBtn &&
    parseInt(activePresetBtn.dataset.seconds, 10) === parseInt(secondsInput.value, 10);

  try {
    tickLoop.pause();
    presetAudio.pause();

    if (isPresetActive) {
      presetAudio.currentTime = presetAudio.currentTime || 0;
      presetAudio.play().catch(() => {});
    } else {
      tickLoop.currentTime = tickLoop.currentTime || 0;
      tickLoop.play().catch(() => {});
    }
  } catch(e) {}

  // when resuming, disable resume button (back to running state)
  setResumeButtonEnabled(false);

  startTimer(remaining, { fromPreset: isPresetActive, resume: true });
}

function resetTimer(){
  clearInterval(intervalId);
  isRunning = false;
  try { tickLoop.pause(); tickLoop.currentTime = 0; presetAudio.pause(); presetAudio.currentTime = 0; } catch(e){}
  const s = parseInt(secondsInput.value,10) || 0;
  remaining = s;
  updateDisplay();
  // no resume available after reset
  setResumeButtonEnabled(false);
}

// === Init & niceties
remaining = parseInt(secondsInput.value,10) || 10;
updateDisplay();

// initial resume button state: disabled unless we start and then pause
setResumeButtonEnabled(false);

secondsInput.addEventListener('input', ()=>{
  if(!isRunning){
    remaining = parseInt(secondsInput.value,10) || 0;
    updateDisplay();
  }
});
secondsInput.addEventListener('keydown', (e) => { if(e.key === 'Enter') startBtn.click(); });

document.addEventListener('visibilitychange', ()=>{
  if(document.hidden && isRunning){ try { tickLoop.pause(); presetAudio.pause(); } catch(e){} }
  else if(!document.hidden && isRunning){
    // If we were running and a preset was active, try to resume the correct audio
    // We determine which audio to resume by checking which one has currentTime > 0 or which button is active
    try {
      // resume whichever is paused but should be playing
      // naive approach: if activePresetBtn exists and its seconds match the input, resume preset audio
      const inputVal = parseInt(secondsInput.value, 10);
      if(activePresetBtn && parseInt(activePresetBtn.dataset.seconds, 10) === inputVal) {
        presetAudio.play().catch(()=>{});
      } else {
        tickLoop.play().catch(()=>{});
      }
    } catch(e){}
  }
});

setVolume(parseFloat(volSlider ? volSlider.value : 0.8));