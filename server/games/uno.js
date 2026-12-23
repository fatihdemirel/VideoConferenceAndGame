const COLORS = ['r', 'y', 'g', 'b'];
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 6;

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

function normalizePlayers(players) {
  return (players || []).slice(0, MAX_PLAYERS).map((player, index) => ({
    id: player.id || null,
    name: player.name || `Oyuncu ${index + 1}`,
    seat: `player${index + 1}`
  }));
}

function setPlayers(game, players) {
  game.players = normalizePlayers(players);
  game.seatOrder = game.players.map((player) => player.seat);
  game.player1 = game.players[0]?.id || null;
  game.player2 = game.players[1]?.id || null;
  game.hostId = game.hostId || game.player1;
  return game;
}

function seatOf(game, socketId) {
  return game?.players?.find((player) => player.id === socketId)?.seat ||
    (game?.player1 === socketId ? 'player1' : game?.player2 === socketId ? 'player2' : null);
}

function nextSeat(game, seat, steps = 1) {
  const order = game.seatOrder?.length ? game.seatOrder : ['player1', 'player2'];
  const index = order.indexOf(seat);
  if (index < 0) return null;
  return order[(index + (game.direction || 1) * steps % order.length + order.length) % order.length];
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
  if (top.value === 'skip') game.currentTurn = nextSeat(game, game.currentTurn);
  else if (top.value === 'reverse') {
    if (game.seatOrder.length === 2) game.currentTurn = nextSeat(game, game.currentTurn);
    else {
      game.direction *= -1;
      game.currentTurn = nextSeat(game, game.currentTurn);
    }
  } else if (top.value === 'draw2') {
    drawInto(game, game.currentTurn, 2);
    game.currentTurn = nextSeat(game, game.currentTurn);
  }
}

function createPlayingState(players, keepScores = false, previous, startingPlayer = 'player1') {
  const seated = normalizePlayers(players);
  const deck = buildDeck();
  const hands = {};
  const scores = {};
  seated.forEach((player) => {
    hands[player.seat] = deck.splice(0, 7);
    scores[player.seat] = keepScores ? (previous?.scores?.[player.seat] || 0) : 0;
  });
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
    phase: 'playing',
    score1: keepScores && previous ? (previous.score1 || 0) : 0,
    score2: keepScores && previous ? (previous.score2 || 0) : 0,
    scores,
    hands,
    deck,
    discard: [top],
    startingPlayer: startingPlayer === 'player2' && seated[1] ? 'player2' : 'player1',
    currentColor: top.color,
    currentTurn: startingPlayer === 'player2' && seated[1] ? seated[1].seat : seated[0]?.seat,
    direction: 1,
    pendingDrawn: null,
    winner: null,
    lastPlayedCardId: null,
    lastPlayedBy: null,
    hostId: previous?.hostId || seated[0]?.id || null
  };
  game.players = seated;
  game.seatOrder = seated.map((player) => player.seat);
  game.player1 = seated[0]?.id || null;
  game.player2 = seated[1]?.id || null;
  applyOpening(game);
  return game;
}

function createLobby(hostId, hostName) {
  return {
    gameId: 'uno',
    phase: 'lobby',
    hostId,
    players: [{ id: hostId, name: hostName || 'Oyuncu' }],
    player1: hostId,
    player2: null
  };
}

function syncLobbyPlayers(game, players) {
  if (!game || game.phase !== 'lobby') return false;
  game.players = (players || []).slice(0, MAX_PLAYERS).map((player) => ({
    id: player.id,
    name: player.name || 'Oyuncu'
  }));
  if (!game.players.some((player) => player.id === game.hostId)) {
    game.hostId = game.players[0]?.id || null;
  }
  game.player1 = game.players[0]?.id || null;
  game.player2 = game.players[1]?.id || null;
  return true;
}

function startGame(lobby, players) {
  if (!lobby || lobby.phase !== 'lobby' || !Array.isArray(players) ||
      players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) return null;
  const game = createPlayingState(players, false, null);
  game.hostId = lobby.hostId || game.player1;
  game.hostOnlyReset = true;
  return game;
}

function getInitialState(keepScores = false, previous, startingPlayer = 'player1') {
  const players = previous?.players?.length
    ? previous.players
    : [
      { id: previous?.player1 || null, name: 'Oyuncu 1' },
      { id: previous?.player2 || null, name: 'Oyuncu 2' }
    ];
  return createPlayingState(players, keepScores, previous, startingPlayer);
}

function replacePlayerId(game, previousId, nextId) {
  if (!game) return;
  game.players?.forEach((player) => {
    if (player.id === previousId) player.id = nextId;
  });
  if (game.player1 === previousId) game.player1 = nextId;
  if (game.player2 === previousId) game.player2 = nextId;
  if (game.hostId === previousId) game.hostId = nextId;
}

function finishIfWon(game, seat) {
  if (game.hands[seat].length) return false;
  game.winner = seat;
  game.currentTurn = null;
  game.pendingDrawn = null;
  game.scores[seat] = (game.scores[seat] || 0) + 1;
  if (seat === 'player1') game.score1 = (game.score1 || 0) + 1;
  else if (seat === 'player2') game.score2 = (game.score2 || 0) + 1;
  return true;
}

function playCard(game, socketId, cardId, color) {
  const seat = seatOf(game, socketId);
  if (!seat || game.phase === 'lobby' || game.winner || game.currentTurn !== seat) return false;
  const hand = game.hands[seat];
  const index = hand.findIndex((card) => card.id === Number(cardId));
  if (index < 0) return false;
  const card = hand[index];
  if (game.pendingDrawn && game.pendingDrawn !== card.id) return false;
  if (!canPlay(game, hand, card)) return false;
  if (card.color == null && !COLORS.includes(color)) return false;

  hand.splice(index, 1);
  game.discard.push(card);
  game.lastPlayedCardId = card.id;
  game.lastPlayedBy = seat;
  game.currentColor = card.color || color;
  game.pendingDrawn = null;
  if (finishIfWon(game, seat)) return true;

  if (card.value === 'reverse') {
    if (game.seatOrder.length === 2) game.currentTurn = nextSeat(game, seat, 2);
    else {
      game.direction *= -1;
      game.currentTurn = nextSeat(game, seat);
    }
  } else if (card.value === 'skip') {
    game.currentTurn = nextSeat(game, seat, 2);
  } else if (card.value === 'draw2' || card.value === 'draw4') {
    const target = nextSeat(game, seat);
    drawInto(game, target, card.value === 'draw2' ? 2 : 4);
    game.currentTurn = nextSeat(game, seat, 2);
  } else {
    game.currentTurn = nextSeat(game, seat);
  }
  return true;
}

function drawCard(game, socketId) {
  const seat = seatOf(game, socketId);
  if (!seat || game.phase === 'lobby' || game.winner || game.currentTurn !== seat || game.pendingDrawn) return false;
  const hand = game.hands[seat];
  if (hand.some((card) => canPlay(game, hand, card))) return false;
  const [id] = drawInto(game, seat, 1);
  if (!id) {
    game.currentTurn = nextSeat(game, seat);
    return true;
  }
  const card = hand.find((item) => item.id === id);
  if (canPlay(game, hand, card)) game.pendingDrawn = id;
  else game.currentTurn = nextSeat(game, seat);
  return true;
}

function passTurn(game, socketId) {
  const seat = seatOf(game, socketId);
  if (!seat || game.phase === 'lobby' || game.winner || game.currentTurn !== seat || !game.pendingDrawn) return false;
  game.pendingDrawn = null;
  game.currentTurn = nextSeat(game, seat);
  return true;
}

function bestColor(hand) {
  const counts = { r: 0, y: 0, g: 0, b: 0 };
  hand.forEach((card) => { if (card.color) counts[card.color] += 1; });
  return COLORS.slice().sort((a, b) => counts[b] - counts[a])[0];
}

function chooseAction(game, level, botId) {
  const seat = seatOf(game, botId);
  if (!seat || game.phase === 'lobby' || game.winner || game.currentTurn !== seat) return null;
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
  if (game?.phase === 'lobby') {
    return {
      gameId: 'uno',
      phase: 'lobby',
      hostId: game.hostId,
      isHost: socketId === game.hostId,
      player1: game.player1,
      player2: game.player2,
      players: game.players.map((player) => ({ ...player })),
      playerCount: game.players.length,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS
    };
  }
  const seat = seatOf(game, socketId);
  const hand = seat ? game.hands[seat] : [];
  const currentPlayer = game.players.find((player) => player.seat === game.currentTurn);
  return {
    gameId: 'uno',
    phase: 'playing',
    player1: game.player1,
    player2: game.player2,
    score1: game.score1,
    score2: game.score2,
    scores: { ...game.scores },
    players: game.players.map((player) => ({
      ...player,
      score: game.scores[player.seat] || 0,
      cardCount: game.hands[player.seat].length,
      isCurrent: player.seat === game.currentTurn
    })),
    hostId: game.hostId,
    isHost: socketId === game.hostId || socketId === game.player1,
    canReset: !game.hostOnlyReset || socketId === game.hostId,
    currentTurn: game.currentTurn,
    currentTurnName: currentPlayer?.name || 'Oyuncu',
    currentTurnCardCount: game.hands[game.currentTurn]?.length || 0,
    currentColor: game.currentColor,
    winner: game.winner,
    top: topCard(game),
    discardStack: game.discard.slice(-4),
    lastPlayedCardId: game.lastPlayedCardId,
    lastPlayedBy: game.lastPlayedBy,
    deckCount: game.deck.length,
    mySeat: seat,
    hand,
    opponentCount: game.hands[nextSeat(game, game.currentTurn)]?.length || 0,
    pendingDrawn: seat && game.currentTurn === seat ? game.pendingDrawn : null,
    playable: seat && game.currentTurn === seat
      ? hand.filter((card) => (!game.pendingDrawn || card.id === game.pendingDrawn) && canPlay(game, hand, card)).map((card) => card.id)
      : []
  };
}

module.exports = {
  MIN_PLAYERS,
  MAX_PLAYERS,
  createLobby,
  syncLobbyPlayers,
  startGame,
  setPlayers,
  replacePlayerId,
  getInitialState,
  playCard,
  drawCard,
  passTurn,
  chooseAction,
  publicState
};
