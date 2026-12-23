const COLORS = ['r', 'y', 'g', 'b'];

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function buildDeck() {
  const deck = [];
  let id = 1;
  const add = (color, value) => deck.push({ id: id++, color, value });
  COLORS.forEach((color) => {
    add(color, 0);
    for (let n = 1; n <= 9; n++) { add(color, n); add(color, n); }
    ['skip', 'reverse', 'draw2'].forEach((value) => { add(color, value); add(color, value); });
  });
  for (let i = 0; i < 4; i++) {
    add(null, 'wild');
    add(null, 'draw4');
  }
  return shuffle(deck);
}

function other(seat) {
  return seat === 'player1' ? 'player2' : 'player1';
}

function seatOf(game, socketId) {
  if (game?.player1 === socketId) return 'player1';
  if (game?.player2 === socketId) return 'player2';
  return null;
}

function topCard(game) {
  return game.discard[game.discard.length - 1] || null;
}

function refill(game) {
  if (game.deck.length || game.discard.length < 2) return;
  const top = game.discard.pop();
  game.deck = shuffle(game.discard);
  game.discard = [top];
}

function drawInto(game, seat, count) {
  const ids = [];
  for (let i = 0; i < count; i++) {
    refill(game);
    const card = game.deck.pop();
    if (!card) break;
    game.hands[seat].push(card);
    ids.push(card.id);
  }
  return ids;
}

function canPlay(game, hand, card) {
  if (!card) return false;
  if (card.value === 'wild') return true;
  if (card.value === 'draw4') return !hand.some((c) => c.color === game.currentColor);
  if (card.color === game.currentColor) return true;
  const top = topCard(game);
  return !!top && card.value === top.value;
}

function applyOpening(game) {
  const top = topCard(game);
  game.currentColor = top.color;
  if (top.value === 'skip' || top.value === 'reverse') game.currentTurn = other(game.currentTurn);
  else if (top.value === 'draw2') {
    drawInto(game, game.currentTurn, 2);
    game.currentTurn = other(game.currentTurn);
  }
}

function getInitialState(keepScores = false, previous, startingPlayer = 'player1') {
  const deck = buildDeck();
  const hands = { player1: deck.splice(0, 7), player2: deck.splice(0, 7) };
  const wilds = [];
  let top = deck.pop();
  while (top && top.color == null) {
    wilds.push(top);
    top = deck.pop();
  }
  deck.push(...wilds);
  shuffle(deck);
  const game = {
    gameId: 'uno',
    player1: keepScores && previous ? previous.player1 : null,
    player2: keepScores && previous ? previous.player2 : null,
    score1: keepScores && previous ? (previous.score1 || 0) : 0,
    score2: keepScores && previous ? (previous.score2 || 0) : 0,
    startingPlayer: startingPlayer === 'player2' ? 'player2' : 'player1',
    hands,
    deck,
    discard: [top],
    currentColor: top.color,
    currentTurn: startingPlayer === 'player2' ? 'player2' : 'player1',
    pendingDrawn: null,
    winner: null
  };
  applyOpening(game);
  return game;
}

function finishIfWon(game, seat) {
  if (game.hands[seat].length) return false;
  game.winner = seat;
  game.currentTurn = null;
  game.pendingDrawn = null;
  if (seat === 'player1') game.score1 += 1;
  else game.score2 += 1;
  return true;
}

function playCard(game, socketId, cardId, color) {
  const seat = seatOf(game, socketId);
  if (!seat || game.winner || game.currentTurn !== seat) return false;
  const hand = game.hands[seat];
  const index = hand.findIndex((card) => card.id === Number(cardId));
  if (index < 0) return false;
  const card = hand[index];
  if (game.pendingDrawn && game.pendingDrawn !== card.id) return false;
  if (!canPlay(game, hand, card)) return false;
  if (card.color == null && !COLORS.includes(color)) return false;

  hand.splice(index, 1);
  game.discard.push(card);
  game.currentColor = card.color || color;
  game.pendingDrawn = null;
  if (finishIfWon(game, seat)) return true;

  if (card.value === 'draw2' || card.value === 'draw4') drawInto(game, other(seat), card.value === 'draw2' ? 2 : 4);
  game.currentTurn = (card.value === 'skip' || card.value === 'reverse' || card.value === 'draw2' || card.value === 'draw4')
    ? seat
    : other(seat);
  return true;
}

function drawCard(game, socketId) {
  const seat = seatOf(game, socketId);
  if (!seat || game.winner || game.currentTurn !== seat || game.pendingDrawn) return false;
  const hand = game.hands[seat];
  if (hand.some((card) => canPlay(game, hand, card))) return false;
  const [id] = drawInto(game, seat, 1);
  if (!id) {
    game.currentTurn = other(seat);
    return true;
  }
  const card = hand.find((item) => item.id === id);
  if (canPlay(game, hand, card)) game.pendingDrawn = id;
  else game.currentTurn = other(seat);
  return true;
}

function passTurn(game, socketId) {
  const seat = seatOf(game, socketId);
  if (!seat || game.winner || game.currentTurn !== seat || !game.pendingDrawn) return false;
  game.pendingDrawn = null;
  game.currentTurn = other(seat);
  return true;
}

function bestColor(hand) {
  const counts = { r: 0, y: 0, g: 0, b: 0 };
  hand.forEach((card) => { if (card.color) counts[card.color] += 1; });
  return COLORS.slice().sort((a, b) => counts[b] - counts[a])[0];
}

function chooseAction(game, level, botId) {
  const seat = seatOf(game, botId);
  if (!seat || game.winner || game.currentTurn !== seat) return null;
  const hand = game.hands[seat];
  const rank = (card) => (
    card.value === 'draw4' ? 80 : card.value === 'draw2' ? 60
      : card.value === 'skip' || card.value === 'reverse' ? 40
        : card.value === 'wild' ? 10 : Number(card.value) || 0
  );
  if (game.pendingDrawn) {
    const card = hand.find((item) => item.id === game.pendingDrawn);
    if (card && canPlay(game, hand, card) && Number(level) >= 3) {
      return { type: 'uno-play', cardId: card.id, color: card.color || bestColor(hand) };
    }
    return { type: 'uno-pass' };
  }
  const legal = hand.filter((card) => canPlay(game, hand, card));
  if (!legal.length) return { type: 'uno-draw' };
  legal.sort((a, b) => rank(b) - rank(a));
  const card = Number(level) < 4 ? legal[Math.floor(Math.random() * legal.length)] : legal[0];
  return { type: 'uno-play', cardId: card.id, color: card.color || bestColor(hand.filter((item) => item.id !== card.id)) };
}

function publicState(game, socketId) {
  const seat = seatOf(game, socketId);
  const hand = seat ? game.hands[seat] : [];
  const myTurn = seat && game.currentTurn === seat;
  return {
    gameId: 'uno',
    player1: game.player1,
    player2: game.player2,
    score1: game.score1,
    score2: game.score2,
    currentTurn: game.currentTurn,
    currentColor: game.currentColor,
    winner: game.winner,
    top: topCard(game),
    deckCount: game.deck.length,
    mySeat: seat,
    hand,
    opponentCount: game.hands[other(seat || 'player1')].length,
    pendingDrawn: myTurn ? game.pendingDrawn : null,
    playable: myTurn
      ? hand.filter((card) => (!game.pendingDrawn || card.id === game.pendingDrawn) && canPlay(game, hand, card)).map((card) => card.id)
      : []
  };
}

module.exports = { getInitialState, playCard, drawCard, passTurn, chooseAction, publicState };
