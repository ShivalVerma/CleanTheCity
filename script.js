'use strict';

// All game state lives here so each round can be safely reset in one place.
const game = {
  playerName: '',
  score: 0,
  level: 1,
  timeLeft: 60,
  correct: 0,
  incorrect: 0,
  combo: 0,
  totalItems: 0,
  remainingItems: 0,
  timerId: null,
  transitionTimerId: null,
  feedbackTimerId: null,
  finalScoreFrameId: null,
  selectedItem: null,
  status: 'welcome',
  challengeToken: null,
  audioContext: null,
  soundEnabled: true,
  starting: false,
  startRequestId: 0,
  leaderboardEntries: []
};

const itemsByCategory = {
  plastic: [
    { emoji: '🧴', name: 'plastic bottle' },
    { emoji: '🛍️', name: 'plastic bag' },
    { emoji: '🥤', name: 'plastic cup' }
  ],
  paper: [
    { emoji: '📰', name: 'newspaper' },
    { emoji: '📦', name: 'cardboard box' },
    { emoji: '📄', name: 'paper sheet' }
  ],
  metal: [
    { emoji: '🥫', name: 'metal can' },
    { emoji: '🪙', name: 'tin container' },
    { emoji: '🔩', name: 'metal object' }
  ]
};

const elements = {
  welcome: document.getElementById('welcomeScreen'),
  game: document.getElementById('gameScreen'),
  end: document.getElementById('endScreen'),
  soundButton: document.getElementById('soundButton'),
  soundIcon: document.getElementById('soundIcon'),
  howToButton: document.getElementById('howToButton'),
  howToOverlay: document.getElementById('howToOverlay'),
  closeHowTo: document.getElementById('closeHowToButton'),
  closeHowToAction: document.getElementById('closeHowToAction'),
  playerName: document.getElementById('playerName'),
  start: document.getElementById('startButton'),
  pause: document.getElementById('pauseButton'),
  restart: document.getElementById('restartButton'),
  gameHome: document.getElementById('gameHomeButton'),
  resume: document.getElementById('resumeButton'),
  pauseOverlay: document.getElementById('pauseOverlay'),
  pauseHome: document.getElementById('pauseHomeButton'),
  playAgain: document.getElementById('playAgainButton'),
  home: document.getElementById('homeButton'),
  playerNameDisplay: document.getElementById('playerNameDisplay'),
  endPlayerName: document.getElementById('endPlayerName'),
  trashArea: document.getElementById('trashArea'),
  score: document.getElementById('scoreValue'),
  timer: document.getElementById('timerValue'),
  level: document.getElementById('levelValue'),
  garbage: document.getElementById('garbageValue'),
  instruction: document.getElementById('gameInstruction'),
  progressTrack: document.querySelector('.progress-track'),
  progressBar: document.getElementById('progressBar'),
  progressText: document.getElementById('progressText'),
  comboBadge: document.getElementById('comboBadge'),
  comboValue: document.getElementById('comboValue'),
  feedbackToast: document.getElementById('feedbackToast'),
  levelBanner: document.getElementById('levelBanner'),
  levelBannerTitle: document.getElementById('levelBannerTitle'),
  levelBannerSubtitle: document.getElementById('levelBannerSubtitle'),
  bestScore: document.getElementById('bestScoreValue'),
  accuracy: document.getElementById('accuracyValue'),
  performanceStars: document.getElementById('performanceStars'),
  resultsLeaderboard: document.getElementById('resultsLeaderboard'),
  leaderboard: document.getElementById('leaderboardList'),
  leaderboardMessage: document.getElementById('leaderboardMessage'),
  saveMessage: document.getElementById('saveMessage')
};

const categoryNames = { paper: 'paper', plastic: 'plastic', metal: 'metal' };

function showScreen(screenName) {
  const screens = { welcome: elements.welcome, game: elements.game, end: elements.end };
  Object.keys(screens).forEach((key) => {
    const isActive = key === screenName;
    screens[key].classList.toggle('is-visible', isActive);
    screens[key].setAttribute('aria-hidden', String(!isActive));
  });
  game.status = screenName;
  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

function updateStats(scoreChanged) {
  elements.score.textContent = String(game.score);
  elements.timer.textContent = `${game.timeLeft}s`;
  elements.timer.classList.toggle('is-low', game.timeLeft <= 10);
  elements.level.textContent = String(game.level);
  elements.garbage.textContent = `${game.remainingItems} / ${game.totalItems}`;
  elements.playerNameDisplay.textContent = game.playerName || 'Eco Hero';
  const cleaned = game.totalItems ? Math.round(((game.totalItems - game.remainingItems) / game.totalItems) * 100) : 0;
  elements.progressBar.style.width = `${cleaned}%`;
  elements.progressText.textContent = `${cleaned}% clean`;
  elements.progressTrack.setAttribute('aria-valuenow', String(cleaned));
  elements.comboBadge.hidden = game.combo < 2;
  elements.comboValue.textContent = String(game.combo);
  if (scoreChanged) animateStat(elements.score);
}

function animateStat(element) {
  element.classList.remove('is-bumping');
  void element.offsetWidth;
  element.classList.add('is-bumping');
}

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function animateItem(element, keyframes, options) {
  if (prefersReducedMotion() || typeof element.animate !== 'function') return null;
  return element.animate(keyframes, options);
}

function showFloatingFeedback(text, type, target) {
  const sceneBounds = document.getElementById('parkScene').getBoundingClientRect();
  const targetBounds = target ? target.getBoundingClientRect() : sceneBounds;
  const feedback = document.createElement('span');
  feedback.className = `floating-feedback ${type}`;
  feedback.textContent = text;
  feedback.style.left = `${targetBounds.left - sceneBounds.left + targetBounds.width / 2}px`;
  feedback.style.top = `${targetBounds.top - sceneBounds.top + targetBounds.height / 2}px`;
  document.getElementById('parkScene').appendChild(feedback);
  feedback.addEventListener('animationend', () => feedback.remove(), { once: true });
}

function burstParticles(target, type) {
  const scene = document.getElementById('parkScene');
  const sceneBounds = scene.getBoundingClientRect();
  const bounds = target.getBoundingClientRect();
  const centerX = bounds.left - sceneBounds.left + bounds.width / 2;
  const centerY = bounds.top - sceneBounds.top + bounds.height / 2;

  for (let index = 0; index < 8; index += 1) {
    const angle = (Math.PI * 2 * index) / 8;
    const distance = 25 + Math.random() * 22;
    const particle = document.createElement('span');
    particle.className = `game-particle ${type}`;
    particle.style.left = `${centerX}px`;
    particle.style.top = `${centerY}px`;
    particle.style.setProperty('--particle-x', `${Math.cos(angle) * distance}px`);
    particle.style.setProperty('--particle-y', `${Math.sin(angle) * distance}px`);
    scene.appendChild(particle);
    particle.addEventListener('animationend', () => particle.remove(), { once: true });
  }
}

function showFeedbackToast(message, type) {
  elements.feedbackToast.textContent = message;
  elements.feedbackToast.className = `feedback-toast ${type} is-visible`;
  if (game.feedbackTimerId) window.clearTimeout(game.feedbackTimerId);
  game.feedbackTimerId = window.setTimeout(() => {
    elements.feedbackToast.classList.remove('is-visible');
    game.feedbackTimerId = null;
  }, 1450);
}

function animateBin(bin, className) {
  bin.classList.remove(className);
  void bin.offsetWidth;
  bin.classList.add(className);
  bin.addEventListener('animationend', () => bin.classList.remove(className), { once: true });
}

function makeItem(category, item, index) {
  const button = document.createElement('button');
  const row = Math.floor(index / 4);
  const column = index % 4;
  const left = 5 + column * 23 + (row % 2 ? 10 : 0) + Math.random() * 5;
  const top = 5 + row * 37 + Math.random() * 9;
  button.type = 'button';
  button.className = 'trash-item';
  button.draggable = true;
  button.dataset.category = category;
  button.dataset.itemName = item.name;
  button.textContent = item.emoji;
  button.style.left = `${Math.min(left, 87)}%`;
  button.style.top = `${Math.min(top, 75)}%`;
  button.style.animationDelay = `${(index % 8) * 35}ms`;
  button.setAttribute('aria-label', `${item.name}; drag to the ${category} bin or tap to select`);
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('dragstart', handleDragStart);
  button.addEventListener('dragend', handleDragEnd);
  button.addEventListener('click', () => selectItem(button));
  return button;
}

function createLevelItems() {
  elements.trashArea.replaceChildren();
  game.selectedItem = null;
  document.getElementById('parkScene').classList.remove('level-changing');
  elements.levelBanner.hidden = true;
  const items = [];
  const countPerCategory = 2 + game.level;

  Object.keys(itemsByCategory).forEach((category) => {
    const categoryItems = itemsByCategory[category];
    for (let index = 0; index < countPerCategory; index += 1) {
      const item = categoryItems[Math.floor(Math.random() * categoryItems.length)];
      items.push({ category, item });
    }
  });

  // Shuffle so the three recycling categories are mixed around the park.
  for (let index = items.length - 1; index > 0; index -= 1) {
    const otherIndex = Math.floor(Math.random() * (index + 1));
    [items[index], items[otherIndex]] = [items[otherIndex], items[index]];
  }

  game.totalItems = items.length;
  game.remainingItems = items.length;
  items.forEach((entry, index) => {
    elements.trashArea.appendChild(makeItem(entry.category, entry.item, index));
  });
  updateStats();
}

function selectItem(item) {
  if (game.status !== 'game' || !item.isConnected) return;
  if (game.selectedItem === item) {
    item.classList.remove('is-selected');
    item.setAttribute('aria-pressed', 'false');
    game.selectedItem = null;
    return;
  }
  if (game.selectedItem) {
    game.selectedItem.classList.remove('is-selected');
    game.selectedItem.setAttribute('aria-pressed', 'false');
  }
  game.selectedItem = item;
  item.classList.add('is-selected');
  item.setAttribute('aria-pressed', 'true');
  playSound('pickup');
  elements.instruction.textContent = `Selected ${item.dataset.itemName}. Now choose the ${categoryNames[item.dataset.category]} bin.`;
}

function handleDragStart(event) {
  if (game.status !== 'game') {
    event.preventDefault();
    return;
  }
  const item = event.currentTarget;
  event.dataTransfer.setData('text/plain', item.dataset.category);
  event.dataTransfer.effectAllowed = 'move';
  item.classList.add('is-dragging');
  item.classList.add('is-selected');
  game.selectedItem = item;
  playSound('pickup');
}

function handleDragEnd(event) {
  event.currentTarget.classList.remove('is-dragging');
  document.querySelectorAll('.recycling-bin').forEach((bin) => bin.classList.remove('is-target'));
}

function addBinEvents() {
  document.querySelectorAll('.recycling-bin').forEach((bin) => {
    bin.addEventListener('dragover', (event) => {
      if (game.status !== 'game') return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      bin.classList.add('is-target');
    });
    bin.addEventListener('dragleave', () => bin.classList.remove('is-target'));
    bin.addEventListener('drop', (event) => {
      event.preventDefault();
      bin.classList.remove('is-target');
      const item = game.selectedItem;
      const draggedCategory = event.dataTransfer.getData('text/plain');
      if (item && draggedCategory === item.dataset.category) sortItem(item, bin.dataset.category);
    });
    bin.addEventListener('click', () => {
      if (game.status === 'game' && game.selectedItem) sortItem(game.selectedItem, bin.dataset.category);
    });
  });
}

function sortItem(item, targetCategory) {
  if (game.status !== 'game' || !item || !item.isConnected || item.dataset.collected === 'true') return;
  const bin = document.querySelector(`.recycling-bin[data-category="${targetCategory}"]`);
  if (item.dataset.category === targetCategory) {
    game.score += 10;
    game.correct += 1;
    game.remainingItems -= 1;
    game.combo += 1;
    playSound('correct');
    elements.instruction.textContent = `Great sorting! ${item.dataset.itemName} belongs in the ${targetCategory} bin.`;
    showFloatingFeedback('+10', 'feedback-positive', bin);
    burstParticles(bin, 'particle-positive');
    animateBin(bin, 'is-celebrating');
    if (game.combo >= 2) {
      showFeedbackToast(game.combo >= 3 ? `🌟 ${game.combo} IN A ROW!` : '✨ NICE STREAK!', 'toast-positive');
    } else {
      showFeedbackToast('Lovely sorting!', 'toast-positive');
    }
    item.dataset.collected = 'true';
    item.disabled = true;
    item.classList.remove('is-selected');
    item.classList.add('is-collected');
    const collectionAnimation = animateItem(item, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.15)', opacity: 0 }], { duration: 210, easing: 'ease-in' });
    if (collectionAnimation) {
      collectionAnimation.addEventListener('finish', () => item.remove(), { once: true });
    } else {
      item.remove();
    }
    game.selectedItem = null;
    updateStats(true);
    if (game.remainingItems === 0) completeLevel();
  } else {
    game.score = Math.max(0, game.score - 5);
    game.incorrect += 1;
    game.combo = 0;
    playSound('incorrect');
    elements.instruction.textContent = `Not quite! ${item.dataset.itemName} belongs in the ${categoryNames[item.dataset.category]} bin. Try again.`;
    showFloatingFeedback('-5', 'feedback-negative', bin);
    animateBin(bin, 'is-shaking');
    showFeedbackToast(`Almost! Try the ${categoryNames[item.dataset.category]} bin.`, 'toast-negative');
    animateItem(item, [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 220 });
    item.classList.remove('is-selected');
    item.setAttribute('aria-pressed', 'false');
    game.selectedItem = null;
    updateStats(true);
  }
}

function completeLevel() {
  game.level += 1;
  updateStats();
  playSound('level');
  elements.levelBannerTitle.textContent = `LEVEL ${game.level - 1} COMPLETE!`;
  elements.levelBannerSubtitle.textContent = `Level ${game.level} has even more litter. You’ve got this!`;
  elements.levelBanner.hidden = false;
  elements.levelBanner.classList.remove('is-visible');
  void elements.levelBanner.offsetWidth;
  elements.levelBanner.classList.add('is-visible');
  document.getElementById('parkScene').classList.add('level-changing');
  elements.instruction.textContent = `Amazing! Get ready for level ${game.level}.`;
  if (game.transitionTimerId) window.clearTimeout(game.transitionTimerId);
  game.transitionTimerId = window.setTimeout(() => {
    game.transitionTimerId = null;
    if (game.status === 'game') createLevelItems();
  }, 850);
}

function playSound(type) {
  if (!game.soundEnabled) return;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!game.audioContext) game.audioContext = new AudioContextClass();
    if (game.audioContext.state === 'suspended') game.audioContext.resume();
    const patterns = {
      click: [450],
      pickup: [360, 530],
      correct: [520, 730],
      incorrect: [220, 165],
      level: [560, 700, 880],
      gameover: [390, 285, 205]
    };
    const notes = patterns[type] || patterns.click;
    const duration = type === 'level' || type === 'gameover' ? 0.15 : 0.1;
    const now = game.audioContext.currentTime;

    notes.forEach((frequency, index) => {
      const startAt = now + index * duration;
      const oscillator = game.audioContext.createOscillator();
      const gain = game.audioContext.createGain();
      oscillator.type = type === 'incorrect' || type === 'gameover' ? 'triangle' : 'sine';
      oscillator.frequency.setValueAtTime(frequency, startAt);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * (type === 'incorrect' ? 0.78 : 1.18), startAt + duration);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.09, startAt + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
      oscillator.connect(gain);
      gain.connect(game.audioContext.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + duration + 0.01);
    });
  } catch (error) {
    // Audio is optional; browsers can block it without affecting gameplay.
    console.info('Sound is unavailable in this browser session.', error);
  }
}

async function requestGameChallenge() {
  try {
    const response = await fetch('index.php?action=start', { method: 'POST', credentials: 'same-origin' });
    const result = await response.json();
    if (!response.ok || !result.success || !result.token) {
      throw new Error(result.message || 'The score service is unavailable.');
    }
    game.challengeToken = result.token;
  } catch (error) {
    game.challengeToken = null;
    elements.instruction.textContent = 'The score service is unavailable. You can still play, but this score may not be saved.';
  }
}

async function startGame() {
  if (game.starting) return;
  const name = elements.playerName.value.trim();
  if (!/^[\p{L}\p{N} _-]{2,24}$/u.test(name)) {
    elements.playerName.setAttribute('aria-invalid', 'true');
    elements.playerName.focus();
    return;
  }
  elements.playerName.removeAttribute('aria-invalid');
  game.starting = true;
  const startRequestId = ++game.startRequestId;
  elements.start.disabled = true;
  if (game.timerId) window.clearInterval(game.timerId);
  if (game.transitionTimerId) window.clearTimeout(game.transitionTimerId);
  if (game.feedbackTimerId) window.clearTimeout(game.feedbackTimerId);
  if (game.finalScoreFrameId) window.cancelAnimationFrame(game.finalScoreFrameId);
  game.timerId = null;
  game.transitionTimerId = null;
  game.feedbackTimerId = null;
  game.finalScoreFrameId = null;
  elements.feedbackToast.className = 'feedback-toast';
  elements.pauseOverlay.hidden = true;
  elements.howToOverlay.hidden = true;
  playSound('click');
  game.playerName = name;
  game.score = 0;
  game.level = 1;
  game.timeLeft = 60;
  game.correct = 0;
  game.incorrect = 0;
  game.combo = 0;
  game.status = 'starting';
  await requestGameChallenge();
  if (startRequestId !== game.startRequestId) return;
  createLevelItems();
  showScreen('game');
  elements.pauseOverlay.hidden = true;
  elements.playerNameDisplay.textContent = name;
  elements.instruction.textContent = game.challengeToken
    ? 'Drag litter to a matching bin, or tap litter and then a bin.'
    : 'You can still play, but the leaderboard service could not be reached.';
  game.timerId = window.setInterval(() => {
    if (game.status !== 'game') return;
    game.timeLeft -= 1;
    updateStats();
    if (game.timeLeft <= 0) finishGame(false);
  }, 1000);
  game.starting = false;
  elements.start.disabled = false;
}

function pauseGame() {
  if (game.status !== 'game') return;
  playSound('click');
  window.clearInterval(game.timerId);
  game.timerId = null;
  elements.pauseOverlay.hidden = false;
  elements.resume.focus();
}

function resumeGame() {
  if (elements.pauseOverlay.hidden) return;
  playSound('click');
  elements.pauseOverlay.hidden = true;
  game.status = 'game';
  game.timerId = window.setInterval(() => {
    if (game.status !== 'game') return;
    game.timeLeft -= 1;
    updateStats();
    if (game.timeLeft <= 0) finishGame(false);
  }, 1000);
  elements.pause.focus();
}

function restartGame() {
  if (game.timerId) window.clearInterval(game.timerId);
  elements.pauseOverlay.hidden = true;
  startGame();
}

async function finishGame(won) {
  if (game.status !== 'game') return;
  if (game.timerId) window.clearInterval(game.timerId);
  if (game.transitionTimerId) window.clearTimeout(game.transitionTimerId);
  if (game.feedbackTimerId) window.clearTimeout(game.feedbackTimerId);
  game.timerId = null;
  game.transitionTimerId = null;
  game.feedbackTimerId = null;
  game.selectedItem = null;
  game.combo = 0;
  elements.levelBanner.hidden = true;
  elements.feedbackToast.className = 'feedback-toast';
  playSound('gameover');
  document.getElementById('endIcon').textContent = won ? '🎉' : '⏰';
  document.getElementById('endEyebrow').textContent = won ? 'MISSION COMPLETE' : 'TIME IS UP';
  document.getElementById('endTitle').textContent = won ? 'What a clean sweep!' : 'Time for a fresh start!';
  elements.endPlayerName.textContent = game.playerName;
  document.getElementById('endDescription').textContent = won
    ? 'You made the city a brighter place.'
    : 'Every item you sorted helped make the city greener.';
  const attempts = game.correct + game.incorrect;
  const accuracy = attempts ? Math.round((game.correct / attempts) * 100) : 0;
  elements.accuracy.textContent = `${accuracy}%`;
  const stars = accuracy >= 90 && game.correct >= 9 ? 3 : accuracy >= 70 && game.correct >= 4 ? 2 : 1;
  elements.performanceStars.setAttribute('aria-label', `${stars} out of 3 stars`);
  [...elements.performanceStars.children].forEach((star, index) => {
    star.classList.toggle('is-earned', index < stars);
  });
  animateFinalScore();
  document.getElementById('levelsCompleted').textContent = String(game.level - 1);
  document.getElementById('correctCount').textContent = String(game.correct);
  document.getElementById('incorrectCount').textContent = String(game.incorrect);
  elements.saveMessage.textContent = 'Saving your score…';
  elements.saveMessage.classList.remove('is-error');
  showScreen('end');
  await saveScore();
}

function animateFinalScore() {
  if (game.finalScoreFrameId) window.cancelAnimationFrame(game.finalScoreFrameId);
  const output = document.getElementById('finalScore');
  if (prefersReducedMotion()) {
    output.textContent = String(game.score);
    game.finalScoreFrameId = null;
    return;
  }
  const startTime = performance.now();
  const duration = 700;
  output.textContent = '0';

  function countFrame(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = 1 - ((1 - progress) ** 3);
    output.textContent = String(Math.round(game.score * eased));
    if (progress < 1) {
      game.finalScoreFrameId = window.requestAnimationFrame(countFrame);
    } else {
      game.finalScoreFrameId = null;
    }
  }

  game.finalScoreFrameId = window.requestAnimationFrame(countFrame);
}

async function saveScore() {
  if (!game.challengeToken) {
    setSaveError('Score not saved. Start the game through XAMPP to connect to the leaderboard.');
    return;
  }
  try {
    const response = await fetch('index.php?action=submit', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: game.playerName,
        score: game.score,
        level: game.level,
        correct: game.correct,
        incorrect: game.incorrect,
        token: game.challengeToken
      })
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Could not save your score.');
    elements.saveMessage.textContent = `Score saved for ${game.playerName}!`;
    await loadLeaderboard();
  } catch (error) {
    setSaveError(error.message || 'Could not save your score. Please check the PHP and database settings.');
  }
}

function setSaveError(message) {
  elements.saveMessage.textContent = message;
  elements.saveMessage.classList.add('is-error');
}

async function loadLeaderboard() {
  try {
    const response = await fetch('index.php?action=leaderboard', { credentials: 'same-origin' });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || 'Could not load scores.');
    game.leaderboardEntries = result.leaderboard;
    renderLeaderboard(elements.leaderboard, game.leaderboardEntries, 3, 'No scores yet — be the first eco hero!');
    renderLeaderboard(elements.resultsLeaderboard, game.leaderboardEntries, 5, 'Play a round to join the leaderboard.');
    const bestScore = game.leaderboardEntries.length ? Number(game.leaderboardEntries[0].score) : 0;
    elements.bestScore.textContent = String(bestScore);
    elements.leaderboardMessage.textContent = '';
  } catch (error) {
    elements.leaderboardMessage.textContent = 'Scores unavailable';
    renderLeaderboard(elements.leaderboard, [], 3, 'Could not load scores. Check XAMPP and MySQL.');
    renderLeaderboard(elements.resultsLeaderboard, [], 5, 'Leaderboard unavailable. Check XAMPP and MySQL.');
  }
}

function renderLeaderboard(list, entries, limit, emptyMessage) {
  list.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement('li');
    empty.className = 'leaderboard-empty';
    empty.textContent = emptyMessage;
    list.appendChild(empty);
    return;
  }

  entries.slice(0, limit).forEach((entry, index) => {
    const row = document.createElement('li');
    const rank = document.createElement('span');
    const name = document.createElement('span');
    const score = document.createElement('span');
    rank.className = 'rank';
    rank.textContent = `0${index + 1}`;
    name.className = 'leader-name';
    name.textContent = entry.name;
    score.className = 'leader-score';
    score.textContent = `${entry.score} pts`;
    row.append(rank, name, score);
    list.appendChild(row);
  });
}

function goHome() {
  playSound('click');
  if (game.timerId) window.clearInterval(game.timerId);
  if (game.transitionTimerId) window.clearTimeout(game.transitionTimerId);
  if (game.feedbackTimerId) window.clearTimeout(game.feedbackTimerId);
  if (game.finalScoreFrameId) window.cancelAnimationFrame(game.finalScoreFrameId);
  game.timerId = null;
  game.transitionTimerId = null;
  game.feedbackTimerId = null;
  game.finalScoreFrameId = null;
  game.starting = false;
  game.startRequestId += 1;
  game.selectedItem = null;
  game.challengeToken = null;
  elements.start.disabled = false;
  elements.pauseOverlay.hidden = true;
  elements.howToOverlay.hidden = true;
  elements.levelBanner.hidden = true;
  elements.feedbackToast.className = 'feedback-toast';
  showScreen('welcome');
  loadLeaderboard();
}

function toggleSound() {
  game.soundEnabled = !game.soundEnabled;
  elements.soundButton.setAttribute('aria-pressed', String(game.soundEnabled));
  elements.soundButton.setAttribute('aria-label', `Turn sound ${game.soundEnabled ? 'off' : 'on'}`);
  elements.soundButton.title = `Turn sound ${game.soundEnabled ? 'off' : 'on'}`;
  elements.soundIcon.textContent = game.soundEnabled ? '🔊' : '🔇';
  elements.soundButton.classList.toggle('is-muted', !game.soundEnabled);
  if (game.soundEnabled) playSound('click');
}

function openHowTo() {
  playSound('click');
  elements.howToOverlay.hidden = false;
  elements.closeHowTo.focus();
}

function closeHowTo() {
  playSound('click');
  elements.howToOverlay.hidden = true;
  elements.howToButton.focus();
}

elements.start.addEventListener('click', startGame);
elements.playerName.addEventListener('input', () => elements.playerName.removeAttribute('aria-invalid'));
elements.playerName.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') startGame();
});
elements.pause.addEventListener('click', pauseGame);
elements.resume.addEventListener('click', resumeGame);
elements.restart.addEventListener('click', restartGame);
elements.gameHome.addEventListener('click', goHome);
elements.pauseHome.addEventListener('click', goHome);
elements.playAgain.addEventListener('click', startGame);
elements.home.addEventListener('click', goHome);
elements.soundButton.addEventListener('click', toggleSound);
elements.howToButton.addEventListener('click', openHowTo);
elements.closeHowTo.addEventListener('click', closeHowTo);
elements.closeHowToAction.addEventListener('click', closeHowTo);
elements.howToOverlay.addEventListener('click', (event) => {
  if (event.target === elements.howToOverlay) closeHowTo();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !elements.howToOverlay.hidden) closeHowTo();
});

addBinEvents();
loadLeaderboard();
