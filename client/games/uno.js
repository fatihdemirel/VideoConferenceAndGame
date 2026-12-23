const unoScore = document.getElementById('unoScore');
const unoStatus = document.getElementById('unoStatus');
const unoPile = document.getElementById('unoPile');
const unoHand = document.getElementById('unoHand');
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

  const cornerBottom = document.createElement('span');
  cornerBottom.className = 'uno-card-corner bottom';
  cornerBottom.textContent = label;

  face.append(cornerTop, center, cornerBottom);
  return face;
}

function renderUnoState(state) {
  if (!unoHand || !unoStatus) return;
  if (unoScore) {
    renderGameScoreboard(
      unoScore,
      state?.player1 ? getParticipantDisplayName(state.player1) : 'Oyuncu 1',
      state?.score1,
      state?.player2 ? getParticipantDisplayName(state.player2) : 'Oyuncu 2',
      state?.score2
    );
  }
  const top = state?.top;
  if (unoPile) {
    unoPile.className = `uno-card pile ${top?.color || 'wild'} ${top ? `value-${top.value}` : ''}`;
    unoPile.replaceChildren();
    if (top) unoPile.appendChild(createUnoCardFace(top));
    unoPile.title = state?.currentColor ? `Seçilen renk: ${UNO_COLOR_NAMES[state.currentColor]}` : '';
  }
  const playable = new Set(state?.playable || []);
  unoHand.replaceChildren();
  const hand = state?.hand || [];
  const middle = (hand.length - 1) / 2;
  const step = hand.length > 1 ? Math.min(3.2, 24 / (hand.length - 1)) : 0;
  hand.forEach((card, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `uno-card ${card.color || 'wild'} value-${card.value}`;
    button.style.setProperty('--fan-angle', `${(index - middle) * step}deg`);
    button.style.setProperty('--fan-lift', `${Math.abs(index - middle) * -1.5}px`);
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
  });
  if (!state?.hand?.some((card) => String(card.id) === unoColors?.dataset.cardId)) unoColors?.classList.add('hidden');

  const myTurn = state?.mySeat && state.currentTurn === state.mySeat;
  if (unoDrawBtn) unoDrawBtn.disabled = !myTurn || !!state?.pendingDrawn || playable.size > 0 || !!state?.winner;
  if (unoPassBtn) unoPassBtn.classList.toggle('hidden', !state?.pendingDrawn);

  const opp = state?.opponentCount ?? 0;
  if (state?.winner) {
    const won = state.winner === state.mySeat;
    unoStatus.textContent = won ? 'Kazandın!' : 'Rakip kazandı!';
  } else if (!state?.player1 || !state?.player2) unoStatus.textContent = 'İkinci oyuncu bekleniyor...';
  else if (state?.pendingDrawn) unoStatus.textContent = 'Çektiğin kartı oyna ya da pas geç.';
  else if (myTurn) unoStatus.textContent = `Senin sıran · rakipte ${opp} kart · renk ${UNO_COLOR_NAMES[state.currentColor] || ''}`;
  else unoStatus.textContent = `Rakibin sırası · rakipte ${opp} kart`;
}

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
