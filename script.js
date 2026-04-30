const boardElement = document.getElementById("board");
const movesLabel = document.getElementById("movesLabel");
const timeLabel = document.getElementById("timeLabel");
const modeBadge = document.getElementById("modeBadge");
const boardModeBadge = document.getElementById("boardModeBadge");
const statusBadge = document.getElementById("statusBadge");
const messageFeed = document.getElementById("messageFeed");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayText = document.getElementById("overlayText");
const peekOverlay = document.getElementById("peekOverlay");
const peekImage = document.getElementById("peekImage");
const peekCaption = document.getElementById("peekCaption");
const startButton = document.getElementById("startButton");
const shuffleButton = document.getElementById("shuffleButton");
const hintButton = document.getElementById("hintButton");
const restartButton = document.getElementById("restartButton");
const pauseButton = document.getElementById("pauseButton");
const soundButton = document.getElementById("soundButton");
const cameraButton = document.getElementById("cameraButton");
const playAgainButton = document.getElementById("playAgainButton");
const changeImageButton = document.getElementById("changeImageButton");
const imageUrlInput = document.getElementById("imageUrlInput");
const assignUrlButton = document.getElementById("assignUrlButton");
const boardTitle = document.getElementById("boardTitle");
const boardSubtitle = document.getElementById("boardSubtitle");
const targetLabel = document.getElementById("targetLabel");

const BOARD_SIZE = 4;

const state = {
  started: false,
  paused: false,
  soundOn: true,
  moves: 0,
  elapsed: 0,
  timerId: null,
  previewTimerId: null,
  hintTimerId: null,
  board: [],
  solvedBoard: [],
  boardSize: BOARD_SIZE,
  blankIndex: 0,
  canInteract: false,
  hintIndex: -1,
  imageSrc: "",
  imageTitle: "No image loaded",
  imageReady: false,
};

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remaining = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remaining}`;
}

function getImageLabel(url) {
  try {
    const parsed = new URL(url, window.location.href);
    const pathPart = parsed.pathname.split("/").filter(Boolean).pop();
    if (pathPart) {
      return decodeURIComponent(pathPart.replace(/[-_]+/g, " ")).replace(/\.[^.]+$/, "");
    }
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "Custom image";
  }
}

function pushMessage(text, accent = "#62e6c7") {
  const item = document.createElement("div");
  item.className = "feed-item";
  item.style.borderLeftColor = accent;
  item.textContent = text;
  messageFeed.prepend(item);
  while (messageFeed.children.length > 5) {
    messageFeed.removeChild(messageFeed.lastChild);
  }
}

function playTone(frequency, duration = 120, type = "sine") {
  if (!state.soundOn) return;
  const context = new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.value = 0.04;
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + duration / 1000);
  oscillator.onended = () => context.close();
}

function buildSolvedBoard(size) {
  const board = [];
  for (let index = 1; index < size * size; index += 1) {
    board.push(index);
  }
  board.push(0);
  return board;
}

function countInversions(board) {
  const values = board.filter((value) => value !== 0);
  let inversions = 0;
  for (let i = 0; i < values.length; i += 1) {
    for (let j = i + 1; j < values.length; j += 1) {
      if (values[i] > values[j]) inversions += 1;
    }
  }
  return inversions;
}

function isSolvable(board, size) {
  const inversions = countInversions(board);
  const blankRowFromBottom = size - Math.floor(board.indexOf(0) / size);

  if (size % 2 !== 0) {
    return inversions % 2 === 0;
  }

  if (blankRowFromBottom % 2 === 0) {
    return inversions % 2 !== 0;
  }

  return inversions % 2 === 0;
}

function createShuffledBoard(size, solvedBoard) {
  const board = [...solvedBoard];
  do {
    for (let index = board.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [board[index], board[randomIndex]] = [board[randomIndex], board[index]];
    }
  } while (!isSolvable(board, size) || board.every((value, index) => value === solvedBoard[index]));
  return board;
}

function getAdjacentIndexes(index) {
  const row = Math.floor(index / state.boardSize);
  const col = index % state.boardSize;
  return [index - 1, index + 1, index - state.boardSize, index + state.boardSize].filter((candidate) => {
    if (candidate < 0 || candidate >= state.board.length) return false;
    const candidateRow = Math.floor(candidate / state.boardSize);
    const candidateCol = candidate % state.boardSize;
    return Math.abs(candidateRow - row) + Math.abs(candidateCol - col) === 1;
  });
}

function setStatus(text, badge = false) {
  if (badge) {
    statusBadge.textContent = text;
  } else {
    boardSubtitle.textContent = text;
  }
}

function updateStats() {
  movesLabel.textContent = state.moves;
  timeLabel.textContent = formatTime(state.elapsed);
  modeBadge.textContent = state.imageReady ? "URL" : "Idle";
  boardModeBadge.textContent = `${state.boardSize}x${state.boardSize} Board`;
  setStatus(state.started ? (state.paused ? "Paused" : "Active") : (state.imageReady ? "Ready" : "Idle"), true);

  if (state.imageReady) {
    boardTitle.textContent = state.started ? `Sliding: ${state.imageTitle}` : `Loaded: ${state.imageTitle}`;
    targetLabel.textContent = `Rebuild the full image from the URL you loaded.`;
    if (!state.started) {
      setStatus(`Press Start Puzzle to begin ${state.imageTitle}.`);
    }
  } else {
    boardTitle.textContent = "Load an image URL to begin";
    targetLabel.textContent = "Paste a direct image URL, then load it into the puzzle.";
    setStatus("Load an image first.");
  }
}

function renderBoard() {
  if (!state.imageReady) {
    boardElement.innerHTML = `
      <div class="board-placeholder">
        <span>Ready for a URL</span>
        <strong>Paste an image link and press Load Image.</strong>
        <p>The puzzle board will appear here once the image is ready.</p>
      </div>
    `;
    return;
  }

  boardElement.innerHTML = "";
  boardElement.style.gridTemplateColumns = `repeat(${state.boardSize}, minmax(0, 1fr))`;
  boardElement.style.gridTemplateRows = `repeat(${state.boardSize}, minmax(0, 1fr))`;

  state.board.forEach((value, index) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = `tile ${value === 0 ? "empty" : ""} ${index === state.hintIndex ? "hint" : ""}`.trim();
    tile.setAttribute("role", "gridcell");
    tile.setAttribute("aria-label", value === 0 ? "Blank space" : `Puzzle tile ${value}`);

    if (value !== 0) {
      const solvedIndex = value - 1;
      const sourceRow = Math.floor(solvedIndex / state.boardSize);
      const sourceCol = solvedIndex % state.boardSize;
      tile.style.backgroundImage = `linear-gradient(135deg, rgba(255,255,255,0.12), rgba(255,255,255,0.02)), url("${state.imageSrc}")`;
      tile.style.backgroundSize = `${state.boardSize * 100}% ${state.boardSize * 100}%`;
      tile.style.backgroundPosition = `${(sourceCol / (state.boardSize - 1)) * 100}% ${(sourceRow / (state.boardSize - 1)) * 100}%`;
      tile.addEventListener("click", () => moveTile(index));
    } else {
      tile.style.backgroundImage = "none";
    }

    boardElement.appendChild(tile);
  });
}

function clearTimer() {
  if (state.timerId) {
    clearInterval(state.timerId);
    state.timerId = null;
  }
}

function clearHint() {
  if (state.hintTimerId) {
    clearTimeout(state.hintTimerId);
    state.hintTimerId = null;
  }
  state.hintIndex = -1;
}

function hidePreview() {
  if (state.previewTimerId) {
    clearTimeout(state.previewTimerId);
    state.previewTimerId = null;
  }
  peekOverlay.classList.add("hidden");
  peekOverlay.setAttribute("aria-hidden", "true");
}

function showPreview() {
  if (!state.imageReady) {
    pushMessage("Load an image first to see the preview.", "#f0b36d");
    return;
  }

  peekImage.src = state.imageSrc;
  peekCaption.textContent = `Full image preview: ${state.imageTitle}`;
  peekOverlay.classList.remove("hidden");
  peekOverlay.setAttribute("aria-hidden", "false");

  if (state.previewTimerId) {
    clearTimeout(state.previewTimerId);
  }

  state.previewTimerId = window.setTimeout(() => {
    hidePreview();
  }, 1400);

  playTone(520, 80, "triangle");
}

function preparePuzzle(url) {
  state.imageSrc = url;
  state.imageTitle = getImageLabel(url);
  state.solvedBoard = buildSolvedBoard(state.boardSize);
  state.board = createShuffledBoard(state.boardSize, state.solvedBoard);
  state.blankIndex = state.board.indexOf(0);
  state.moves = 0;
  state.elapsed = 0;
  state.canInteract = false;
  state.started = false;
  state.paused = false;
  state.imageReady = true;
  clearHint();
  clearTimer();
  hidePreview();
  overlay.classList.add("hidden");
  overlay.setAttribute("aria-hidden", "true");
  updateStats();
  renderBoard();
}

function loadImageFromUrl() {
  const url = (imageUrlInput.value || "").trim();
  if (!url) {
    pushMessage("Paste an image URL first.", "#f0b36d");
    imageUrlInput.focus();
    return;
  }

  const testImage = new Image();
  testImage.onload = () => {
    preparePuzzle(url);
    pushMessage(`Loaded image: ${state.imageTitle}. Press Start Puzzle when ready.`, "#62e6c7");
    playTone(620, 90, "sine");
  };
  testImage.onerror = () => {
    pushMessage("That URL could not be loaded as an image.", "#ff6b8b");
  };
  testImage.src = url;
}

function startPuzzle() {
  if (!state.imageReady) {
    pushMessage("Load an image URL first.", "#f0b36d");
    return;
  }

  if (state.started) {
    pushMessage("The puzzle is already running.", "#9bb1cf");
    return;
  }

  state.started = true;
  state.paused = false;
  state.canInteract = true;
  clearTimer();
  state.timerId = window.setInterval(() => {
    if (!state.started || state.paused) return;
    state.elapsed += 1;
    updateStats();
  }, 1000);
  updateStats();
  setStatus(`Slide tiles to rebuild ${state.imageTitle}.`);
  pushMessage(`Puzzle started for ${state.imageTitle}.`, "#62e6c7");
}

function resetPuzzle() {
  if (!state.imageReady) {
    pushMessage("Load an image URL first.", "#f0b36d");
    return;
  }

  preparePuzzle(state.imageSrc);
  pushMessage("Puzzle board reset.", "#f0b36d");
  playTone(330, 90, "square");
}

function reshuffleBoard() {
  if (!state.imageReady) {
    pushMessage("Load an image URL first.", "#f0b36d");
    return;
  }

  if (!state.started) {
    pushMessage("Start the puzzle first to reshuffle.", "#9bb1cf");
    return;
  }

  state.board = createShuffledBoard(state.boardSize, state.solvedBoard);
  state.blankIndex = state.board.indexOf(0);
  state.moves += 4;
  clearHint();
  renderBoard();
  updateStats();
  pushMessage("The board was reshuffled.", "#f0b36d");
  playTone(420, 90, "triangle");
}

function togglePause() {
  if (!state.started) return;
  state.paused = !state.paused;
  pauseButton.textContent = state.paused ? "Resume" : "Pause";
  pushMessage(state.paused ? "Game paused." : "Game resumed.", "#62a3ff");
  setStatus(state.paused ? "Paused" : `Slide tiles to rebuild ${state.imageTitle}.`, true);
}

function toggleSound() {
  state.soundOn = !state.soundOn;
  soundButton.textContent = state.soundOn ? "Sound On" : "Sound Off";
  pushMessage(state.soundOn ? "Sound enabled." : "Sound muted.", "#9bb1cf");
  if (state.soundOn) {
    playTone(660, 80, "sine");
  }
}

function checkSolved() {
  return state.board.every((value, index) => value === state.solvedBoard[index]);
}

function completePuzzle() {
  clearTimer();
  state.canInteract = false;
  state.started = false;
  state.paused = false;
  overlayTitle.textContent = `${state.imageTitle} solved`;
  overlayText.textContent = `You completed the puzzle in ${formatTime(state.elapsed)} with ${state.moves} moves.`;
  playAgainButton.textContent = "Play Again";
  overlay.classList.remove("hidden");
  overlay.setAttribute("aria-hidden", "false");
  playTone(880, 180, "triangle");
  pushMessage(`Puzzle solved in ${state.moves} moves.`, "#62e6c7");
}

function canMove(index) {
  return getAdjacentIndexes(state.blankIndex).includes(index);
}

function moveTile(index) {
  if (!state.canInteract || state.paused || state.board[index] === 0) return;
  if (!canMove(index)) return;

  [state.board[index], state.board[state.blankIndex]] = [state.board[state.blankIndex], state.board[index]];
  state.blankIndex = index;
  state.moves += 1;
  clearHint();
  renderBoard();
  updateStats();
  playTone(560 + (state.moves % 4) * 70, 70, "triangle");

  if (checkSolved()) {
    completePuzzle();
  }
}

function useHint() {
  if (!state.imageReady || !state.started || state.paused) return;

  const adjacent = getAdjacentIndexes(state.blankIndex);
  if (adjacent.length === 0) return;

  const targetValue = state.blankIndex === state.board.length - 1 ? 0 : state.blankIndex + 1;
  const exactMatch = adjacent.find((index) => state.board[index] === targetValue);
  const hintIndex = exactMatch !== undefined ? exactMatch : adjacent.find((index) => state.board[index] !== state.solvedBoard[index]) ?? adjacent[0];

  clearHint();
  state.hintIndex = hintIndex;
  renderBoard();
  pushMessage(`Hint: move tile ${state.board[hintIndex]} into the blank space.`, "#62e6c7");

  state.hintTimerId = window.setTimeout(() => {
    clearHint();
    renderBoard();
  }, 1800);
}

function playAgain() {
  overlay.classList.add("hidden");
  overlay.setAttribute("aria-hidden", "true");
  if (!state.imageReady) {
    imageUrlInput.focus();
    return;
  }
  preparePuzzle(state.imageSrc);
  startPuzzle();
}

function focusImageInput() {
  overlay.classList.add("hidden");
  overlay.setAttribute("aria-hidden", "true");
  imageUrlInput.focus();
}

function handleKeyboard(event) {
  if (!state.started || state.paused) return;

  const key = event.key.toLowerCase();
  const targetMap = {
    arrowleft: state.blankIndex - 1,
    a: state.blankIndex - 1,
    arrowright: state.blankIndex + 1,
    d: state.blankIndex + 1,
    arrowup: state.blankIndex - state.boardSize,
    w: state.blankIndex - state.boardSize,
    arrowdown: state.blankIndex + state.boardSize,
    s: state.blankIndex + state.boardSize,
  };

  if (!(key in targetMap)) return;

  const candidateIndex = targetMap[key];
  if (candidateIndex < 0 || candidateIndex >= state.board.length) return;

  const blankRow = Math.floor(state.blankIndex / state.boardSize);
  const candidateRow = Math.floor(candidateIndex / state.boardSize);
  if (Math.abs(blankRow - candidateRow) > 1) return;

  if (canMove(candidateIndex)) {
    moveTile(candidateIndex);
  }
}

startButton.addEventListener("click", startPuzzle);
shuffleButton.addEventListener("click", reshuffleBoard);
hintButton.addEventListener("click", useHint);
restartButton.addEventListener("click", resetPuzzle);
pauseButton.addEventListener("click", togglePause);
soundButton.addEventListener("click", toggleSound);
cameraButton.addEventListener("click", showPreview);
playAgainButton.addEventListener("click", playAgain);
changeImageButton.addEventListener("click", focusImageInput);
assignUrlButton.addEventListener("click", loadImageFromUrl);
imageUrlInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    loadImageFromUrl();
  }
});
window.addEventListener("keydown", handleKeyboard);

updateStats();
renderBoard();
pushMessage("Paste an image URL, then press Load Image.", "#62a3ff");