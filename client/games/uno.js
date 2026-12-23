const unoScore = document.getElementById('unoScore');
const unoStatus = document.getElementById('unoStatus');
const unoLobby = document.getElementById('unoLobby');
const unoLobbyPlayers = document.getElementById('unoLobbyPlayers');
const unoLobbyStatus = document.getElementById('unoLobbyStatus');
const unoStartBtn = document.getElementById('unoStartBtn');
const unoPlayArea = document.getElementById('unoPlayArea');
const unoPile = document.getElementById('unoPile');
const unoHand = document.getElementById('unoHand');
const unoSelfName = document.getElementById('unoSelfName');
const unoDrawBtn = document.getElementById('unoDrawBtn');
const unoPassBtn = document.getElementById('unoPassBtn');
const unoColors = document.getElementById('unoColors');
const unoResetBtn = document.getElementById('unoResetBtn');
const UNO_COLOR_NAMES = { r: 'Kırmızı', y: 'Sarı', g: 'Yeşil', b: 'Mavi' };
const UNO_VALUE_NAMES = {
  skip: 'Pas geç',
  reverse: 'Yön değiştir',
  draw2: '2 kart çek',
  wild: 'Renk seç',
  draw4: '4 kart çek'
};
const UNO_SPECIAL_LABELS = {
  skip: 'ATLA',
  reverse: 'TERS',
  draw2: '+2 KART',
  wild: 'JOKER',
  draw4: '+4 KART'
};
let unoHasRenderedState = false;
let unoLastPlayedCardId = null;

function unoLabel(card) {
  if (!card) return '';
  if (card.value === 'skip') return '⊘';
  if (card.value === 'reverse') return '⇄';
  if (card.value === 'draw2') return '+2';
  if (card.value === 'wild') return '★';
  if (card.value === 'draw4') return '+4';
  return String(card.value);
}

function createUnoCardFace(card) {
  const face = document.createElement('span');
  face.className = 'uno-card-face';
  face.setAttribute('aria-hidden', 'true');

  const label = card.value === 'wild' ? 'WILD'
    : card.value === 'draw4' ? '+4'
      : unoLabel(card);
  const cornerTop = document.createElement('span');
  cornerTop.className = 'uno-card-corner top';
  cornerTop.textContent = label;

  const center = document.createElement('span');
  center.className = 'uno-card-center';
  center.textContent = card.value === 'wild' ? 'WILD' : unoLabel(card);

  const specialLabel = UNO_SPECIAL_LABELS[card.value];
  if (specialLabel) {
    const type = document.createElement('span');
    type.className = 'uno-card-special-label';
    type.textContent = specialLabel;
    face.append(cornerTop, center, type);
  } else {
    face.append(cornerTop, center);
  }

  const cornerBottom = document.createElement('span');
  cornerBottom.className = 'uno-card-corner bottom';
  cornerBottom.textContent = label;

  face.append(cornerBottom);
  return face;
}

function animateUnoPlay(handRect, playerRect) {
  const topCard = unoPile?.querySelector('.pile-top');
  if (!topCard || typeof topCard.animate !== 'function' ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  const from = handRect || playerRect;
  if (!from?.width || !from?.height) return;
  const to = topCard.getBoundingClientRect();
  const flyingCard = topCard.cloneNode(true);
  flyingCard.classList.add('uno-flight-card');
  Object.assign(flyingCard.style, {
    position: 'fixed',
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    margin: '0',
    zIndex: '10000',
    pointerEvents: 'none',
    transformOrigin: 'center'
  });
  document.body.appendChild(flyingCard);
  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  const scaleX = to.width / from.width;
  const scaleY = to.height / from.height;
  const animation = flyingCard.animate([
    { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
    { transform: `translate(${x * 0.72}px, ${y * 0.72}px) scale(${1 + (scaleX - 1) * 0.72}, ${1 + (scaleY - 1) * 0.72}) rotate(250deg)`, offset: 0.72, opacity: 1 },
    { transform: `translate(${x}px, ${y}px) scale(${scaleX}, ${scaleY}) rotate(360deg)`, opacity: 0.92 }
  ], { duration: 460, easing: 'cubic-bezier(.2,.75,.25,1)' });
  animation.onfinish = () => {
    flyingCard.remove();
    unoPile.classList.add('is-arriving');
    setTimeout(() => unoPile.classList.remove('is-arriving'), 280);
  };
  animation.oncancel = () => flyingCard.remove();
}

function animateUnoDraw(cardElement, delay = 0) {
  const from = unoDrawBtn?.getBoundingClientRect();
  if (!from?.width || !from?.height || typeof cardElement.animate !== 'function' ||
      (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  const to = cardElement.getBoundingClientRect();
  const flyingCard = cardElement.cloneNode(true);
  flyingCard.classList.add('uno-flight-card');
  flyingCard.disabled = false;
  flyingCard.tabIndex = -1;
  flyingCard.setAttribute('aria-hidden', 'true');
  Object.assign(flyingCard.style, {
    position: 'fixed',
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    margin: '0',
    zIndex: '10000',
    pointerEvents: 'none',
    transformOrigin: 'center',
    '--fan-lift': '0px',
    '--fan-angle': '0deg'
  });
  cardElement.style.visibility = 'hidden';
  document.body.appendChild(flyingCard);
  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  const scaleX = to.width / from.width;
  const scaleY = to.height / from.height;
  const animation = flyingCard.animate([
    { transform: 'translate(0, 0) scale(1) rotate(-4deg)', opacity: 1 },
    { transform: `translate(${x * 0.72}px, ${y * 0.72}px) scale(${1 + (scaleX - 1) * 0.72}, ${1 + (scaleY - 1) * 0.72}) rotate(250deg)`, offset: 0.72, opacity: 1 },
    { transform: `translate(${x}px, ${y}px) scale(${scaleX}, ${scaleY}) rotate(360deg)`, opacity: 1 }
  ], { duration: 460, delay, easing: 'cubic-bezier(.2,.75,.25,1)' });
  const finish = () => {
    flyingCard.remove();
    cardElement.style.visibility = '';
  };
  animation.onfinish = finish;
  animation.oncancel = finish;
}

function renderUnoState(state) {
  if (!unoStatus) return;
  const isLobby = state?.phase === 'lobby';
  const previousHandRects = new Map();
  const previousPlayerRects = new Map();
  unoHand?.querySelectorAll('[data-card-id]').forEach((card) => {
    previousHandRects.set(card.dataset.cardId, card.getBoundingClientRect());
  });
  unoScore?.querySelectorAll('[data-seat]').forEach((player) => {
    previousPlayerRects.set(player.dataset.seat, player.getBoundingClientRect());
  });
  const playedCardId = state?.lastPlayedCardId;
  const shouldAnimate = !isLobby && state && unoHasRenderedState &&
    playedCardId != null && playedCardId !== unoLastPlayedCardId;
  const drawnCardIds = new Set(
    !isLobby && state && unoHasRenderedState
      ? (state.hand || []).filter((card) => !previousHandRects.has(String(card.id))).map((card) => String(card.id))
      : []
  );
  unoLobby?.classList.toggle('hidden', !isLobby);
  unoPlayArea?.classList.toggle('hidden', isLobby || !state);
  if (unoScore) {
    unoScore.replaceChildren();
    unoScore.classList.toggle('hidden', isLobby || !state);
  }
  if (!state) {
    unoHasRenderedState = false;
    unoLastPlayedCardId = null;
    return;
  }

  const players = state.players || [];
  if (isLobby) {
    if (unoSelfName) {
      unoSelfName.textContent = '';
      unoSelfName.classList.add('hidden');
    }
    if (unoLobbyPlayers) {
      unoLobbyPlayers.replaceChildren();
      players.forEach((player) => {
        const item = document.createElement('span');
        item.className = `uno-lobby-player${player.id === state.hostId ? ' host' : ''}`;
        item.textContent = player.name;
        unoLobbyPlayers.appendChild(item);
      });
    }
    const count = state.playerCount ?? players.length;
    const minimum = state.minPlayers || 2;
    const maximum = state.maxPlayers || 6;
    if (unoLobbyStatus) {
      unoLobbyStatus.textContent = count < minimum
        ? `${count}/${maximum} oyuncu · Başlatmak için en az ${minimum} kişi gerekir.`
        : `${count}/${maximum} oyuncu · Masa sahibi oyunu başlatabilir.`;
    }
    if (unoStartBtn) {
      unoStartBtn.classList.toggle('hidden', !state.isHost);
      unoStartBtn.disabled = count < minimum;
      unoStartBtn.textContent = `Oyunu başlat (${count}/${maximum})`;
    }
    unoStatus.textContent = 'Oyuncular masaya katılıyor';
    unoHasRenderedState = false;
    unoLastPlayedCardId = null;
    return;
  }

  const self = players.find((player) => player.seat === state.mySeat);
  if (unoSelfName) {
    const cardCount = self?.cardCount ?? state.hand?.length ?? 0;
    unoSelfName.textContent = self ? `${self.name} · ${cardCount} kart` : '';
    unoSelfName.classList.toggle('hidden', !self);
    unoSelfName.classList.toggle('current', self?.seat === state.currentTurn);
  }
  if (unoScore) {
    players.filter((player) => player.seat !== state.mySeat).forEach((player) => {
      const chip = document.createElement('span');
      chip.className = `uno-player-chip${player.isCurrent ? ' current' : ''}`;
      chip.dataset.seat = player.seat;
      const name = document.createElement('span');
      name.className = 'uno-player-name';
      name.textContent = player.name;
      const count = document.createElement('span');
      count.className = 'uno-player-cards';
      count.textContent = `${player.cardCount} kart`;
      chip.append(name, count);
      unoScore.appendChild(chip);
    });
  }
  const top = state?.top;
  if (unoPile) {
    unoPile.className = 'uno-discard-pile';
    unoPile.replaceChildren();
    const stack = (state?.discardStack?.length ? state.discardStack : top ? [top] : []).slice(-4);
    const middle = (stack.length - 1) / 2;
    stack.forEach((card, index) => {
      const cardElement = document.createElement('div');
      cardElement.className = `uno-card pile ${card.color || 'wild'} value-${card.value}${index === stack.length - 1 ? ' pile-top' : ''}`;
      cardElement.setAttribute('aria-hidden', 'true');
      cardElement.style.setProperty('--stack-x', `${(index - middle) * 2}px`);
      cardElement.style.setProperty('--stack-y', `${Math.abs(index - middle)}px`);
      cardElement.style.setProperty('--stack-rotation', `${(index - middle) * 4}deg`);
      cardElement.style.zIndex = String(index + 1);
      cardElement.appendChild(createUnoCardFace(card));
      unoPile.appendChild(cardElement);
    });
    unoPile.title = state?.currentColor ? `Seçilen renk: ${UNO_COLOR_NAMES[state.currentColor]}` : '';
  }
  const playable = new Set(state?.playable || []);
  unoHand.replaceChildren();
  const hand = state?.hand || [];
  const middle = (hand.length - 1) / 2;
  const step = hand.length > 1 ? Math.min(3.2, 24 / (hand.length - 1)) : 0;
  const drawnCards = [];
  hand.forEach((card, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `uno-card ${card.color || 'wild'} value-${card.value}`;
    button.dataset.cardId = String(card.id);
    const canPlayCard = playable.has(card.id);
    if (canPlayCard) button.classList.add('playable');
    button.style.setProperty('--fan-angle', `${(index - middle) * step}deg`);
    button.style.setProperty('--fan-lift', `${Math.abs(index - middle) * -1.5 - (canPlayCard ? 6 : 0)}px`);
    button.setAttribute('aria-label', `${card.color ? `${UNO_COLOR_NAMES[card.color]} ` : ''}${UNO_VALUE_NAMES[card.value] || card.value}`);
    button.appendChild(createUnoCardFace(card));
    button.disabled = !playable.has(card.id);
    button.addEventListener('click', () => {
      if (!card.color) {
        unoColors?.classList.remove('hidden');
        unoColors.dataset.cardId = String(card.id);
        return;
      }
      unoColors?.classList.add('hidden');
      socket.emit('game-uno-play', { cardId: card.id });
    });
    unoHand.appendChild(button);
    if (drawnCardIds.has(String(card.id))) drawnCards.push(button);
  });
  drawnCards.forEach((card, index) => animateUnoDraw(card, index * 90));
  if (shouldAnimate) {
    const playedBy = state.lastPlayedBy;
    animateUnoPlay(
      previousHandRects.get(String(playedCardId)),
      previousPlayerRects.get(playedBy)
    );
  }
  unoHasRenderedState = true;
  unoLastPlayedCardId = playedCardId ?? null;
  if (!state?.hand?.some((card) => String(card.id) === unoColors?.dataset.cardId)) unoColors?.classList.add('hidden');

  const myTurn = state?.mySeat && state.currentTurn === state.mySeat;
  if (unoDrawBtn) unoDrawBtn.disabled = !myTurn || !!state?.pendingDrawn || playable.size > 0 || !!state?.winner;
  if (unoPassBtn) unoPassBtn.classList.toggle('hidden', !state?.pendingDrawn);
  if (unoResetBtn) {
    unoResetBtn.classList.toggle('hidden', !(state.canReset ?? state.isHost));
    unoResetBtn.textContent = 'Yeni oyun';
  }

  if (state?.winner) {
    const won = state.winner === state.mySeat;
    const winnerName = players.find((player) => player.seat === state.winner)?.name || 'Oyuncu';
    unoStatus.textContent = won ? 'Kazandın!' : `${winnerName} kazandı!`;
  } else if (state?.pendingDrawn) unoStatus.textContent = 'Çektiğin kartı oyna ya da pas geç.';
  else if (myTurn) unoStatus.textContent = `Senin sıran · renk ${UNO_COLOR_NAMES[state.currentColor] || ''}`;
  else unoStatus.textContent = `Sıra ${state.currentTurnName || 'rakibinde'} · ${state.currentTurnCardCount ?? 0} kart`;
}

unoStartBtn?.addEventListener('click', () => socket.emit('game-uno-start'));
unoDrawBtn?.addEventListener('click', () => socket.emit('game-uno-draw'));
unoPassBtn?.addEventListener('click', () => socket.emit('game-uno-pass'));
unoResetBtn?.addEventListener('click', () => { if (currentRoomId) socket.emit('game-reset-request'); });
unoColors?.addEventListener('click', (event) => {
  const color = event.target.closest('[data-color]')?.dataset.color;
  const cardId = Number(unoColors.dataset.cardId);
  if (!color || !cardId) return;
  unoColors.classList.add('hidden');
  socket.emit('game-uno-play', { cardId, color });
});
