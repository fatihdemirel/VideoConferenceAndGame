const MIN_PLAYERS = 4;
const MAX_PLAYERS = 12;

const PHASE_MS = {
  vampire: 25_000,
  doctor: 20_000,
  seer: 20_000,
  day: 90_000,
  vote: 40_000
};

const ROLE_LABELS = {
  vampire: 'Vampir',
  villager: 'Köylü',
  doctor: 'Doktor',
  seer: 'Kahin'
};

function shuffle(list) {
  const items = [...list];
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
  return items;
}

function roleCounts(playerCount) {
  return {
    vampire: playerCount >= 8 ? 2 : 1,
    doctor: playerCount >= 5 ? 1 : 0,
    seer: playerCount >= 6 ? 1 : 0
  };
}

function createLobby(hostId, hostName) {
  return {
    gameId: 'vampire',
    phase: 'lobby',
    hostId,
    players: [{ id: hostId, name: hostName, alive: true, connected: true, role: null }],
    winner: null,
    winReason: null,
    phaseDeadline: null,
    nightNumber: 0,
    vampireVotes: {},
    doctorHeal: null,
    seerInspect: null,
    seerLastResult: null,
    votes: {},
    lastNight: null,
    lastVote: null,
    log: []
  };
}

function syncLobbyPlayers(game, seatedPlayers) {
  if (!game || game.gameId !== 'vampire' || game.phase !== 'lobby') return game;
  const previousHost = game.hostId;
  game.players = seatedPlayers.map((player) => ({
    id: player.id,
    name: player.name,
    alive: true,
    connected: true,
    role: null
  }));
  if (game.players.length > 0) {
    game.hostId = game.players[0].id;
  }
  if (previousHost && game.players.some((player) => player.id === previousHost)) {
    game.hostId = previousHost;
  }
  return game;
}

function playerById(game, playerId) {
  return game?.players?.find((player) => player.id === playerId) || null;
}

function livingPlayers(game) {
  return (game?.players || []).filter((player) => player.alive);
}

function livingRole(game, role) {
  return livingPlayers(game).filter((player) => player.role === role);
}

function assignRoles(game) {
  const counts = roleCounts(game.players.length);
  const roles = [
    ...Array(counts.vampire).fill('vampire'),
    ...Array(counts.doctor).fill('doctor'),
    ...Array(counts.seer).fill('seer')
  ];
  while (roles.length < game.players.length) roles.push('villager');
  const shuffled = shuffle(roles);
  game.players.forEach((player, index) => {
    player.role = shuffled[index];
    player.alive = true;
    player.connected = true;
  });
}

function resetNightActions(game) {
  game.vampireVotes = {};
  game.doctorHeal = null;
  game.seerInspect = null;
}

function checkWinner(game) {
  const living = livingPlayers(game);
  const vampires = living.filter((player) => player.role === 'vampire');
  const villagers = living.filter((player) => player.role !== 'vampire');
  if (vampires.length === 0) {
    game.winner = 'villagers';
    game.winReason = 'Bütün vampirler yok edildi.';
    game.phase = 'ended';
    game.phaseDeadline = null;
    return true;
  }
  if (vampires.length >= villagers.length) {
    game.winner = 'vampires';
    game.winReason = 'Vampirler köylüleri sayıca eledi.';
    game.phase = 'ended';
    game.phaseDeadline = null;
    return true;
  }
  return false;
}

function setPhase(game, phase, now = Date.now()) {
  game.phase = phase;
  game.phaseDeadline = PHASE_MS[phase] ? now + PHASE_MS[phase] : null;
}

function beginNight(game, now = Date.now()) {
  if (checkWinner(game)) return;
  game.nightNumber += 1;
  game.lastVote = null;
  resetNightActions(game);
  setPhase(game, 'vampire', now);
}

function resolveNight(game) {
  const livingVampireIds = livingRole(game, 'vampire').map((player) => player.id);
  const tally = {};
  livingVampireIds.forEach((vampireId) => {
    const targetId = game.vampireVotes[vampireId];
    if (!targetId || !playerById(game, targetId)?.alive) return;
    tally[targetId] = (tally[targetId] || 0) + 1;
  });
  let killTarget = null;
  let bestVotes = 0;
  Object.entries(tally).forEach(([targetId, votes]) => {
    if (votes > bestVotes) {
      bestVotes = votes;
      killTarget = targetId;
    } else if (votes === bestVotes) {
      killTarget = null;
    }
  });

  const healedId = game.doctorHeal && playerById(game, game.doctorHeal)?.alive ? game.doctorHeal : null;
  const killedId = killTarget && killTarget !== healedId ? killTarget : null;
  if (killedId) {
    const victim = playerById(game, killedId);
    if (victim) victim.alive = false;
  }

  const inspected = game.seerInspect ? playerById(game, game.seerInspect) : null;
  game.seerLastResult = inspected
    ? { targetId: inspected.id, role: inspected.role, isVampire: inspected.role === 'vampire' }
    : null;

  const killedName = killedId ? playerById(game, killedId)?.name : null;
  game.lastNight = {
    killedId,
    healedId: killedId ? null : healedId && healedId === killTarget ? healedId : null,
    message: killedName
      ? `Gece ${killedName} vampirler tarafından öldürüldü.`
      : 'Gece kimse ölmedi.'
  };
  game.log.push(game.lastNight.message);
}

function resolveVote(game) {
  const living = livingPlayers(game);
  const tally = {};
  living.forEach((player) => {
    const targetId = game.votes[player.id];
    if (!targetId || !playerById(game, targetId)?.alive) return;
    tally[targetId] = (tally[targetId] || 0) + 1;
  });
  let lynchedId = null;
  let bestVotes = 0;
  Object.entries(tally).forEach(([targetId, votes]) => {
    if (votes > bestVotes) {
      bestVotes = votes;
      lynchedId = targetId;
    } else if (votes === bestVotes) {
      lynchedId = null;
    }
  });
  if (lynchedId) {
    const victim = playerById(game, lynchedId);
    if (victim) victim.alive = false;
  }
  const lynchedName = lynchedId ? playerById(game, lynchedId)?.name : null;
  game.lastVote = {
    lynchedId,
    tally,
    message: lynchedName
      ? `Köy ${lynchedName} adlı oyuncuyu astı.`
      : 'Oylama berabere bitti; kimse asılmadı.'
  };
  game.log.push(game.lastVote.message);
  game.votes = {};
}

function continueAfterNight(game, now = Date.now()) {
  resolveNight(game);
  if (checkWinner(game)) return;
  setPhase(game, 'day', now);
}

function continueAfterVote(game, now = Date.now()) {
  resolveVote(game);
  if (checkWinner(game)) return;
  beginNight(game, now);
}

function requiredActors(game) {
  if (game.phase === 'vampire') return livingRole(game, 'vampire');
  if (game.phase === 'doctor') return livingRole(game, 'doctor');
  if (game.phase === 'seer') return livingRole(game, 'seer');
  if (game.phase === 'vote') return livingPlayers(game);
  return [];
}

function actorsHaveFinished(game) {
  const actors = requiredActors(game);
  if (actors.length === 0) return true;
  if (game.phase === 'vampire') {
    return actors.every((player) => game.vampireVotes[player.id]);
  }
  if (game.phase === 'doctor') return Boolean(game.doctorHeal);
  if (game.phase === 'seer') return Boolean(game.seerInspect);
  if (game.phase === 'vote') {
    return actors.every((player) => game.votes[player.id]);
  }
  return false;
}

function skipEmptyNightPhase(game, now = Date.now()) {
  if (game.phase === 'vampire' && livingRole(game, 'vampire').length === 0) {
    continueAfterNight(game, now);
    return true;
  }
  if (game.phase === 'doctor' && livingRole(game, 'doctor').length === 0) {
    if (livingRole(game, 'seer').length > 0) setPhase(game, 'seer', now);
    else continueAfterNight(game, now);
    return true;
  }
  if (game.phase === 'seer' && livingRole(game, 'seer').length === 0) {
    continueAfterNight(game, now);
    return true;
  }
  return false;
}

function advancePhase(game, now = Date.now()) {
  if (!game || game.gameId !== 'vampire' || game.winner) return false;
  if (game.phase === 'vampire') {
    const hasDoctor = livingRole(game, 'doctor').length > 0;
    const hasSeer = livingRole(game, 'seer').length > 0;
    if (hasDoctor) setPhase(game, 'doctor', now);
    else if (hasSeer) setPhase(game, 'seer', now);
    else continueAfterNight(game, now);
    skipEmptyNightPhase(game, now);
    return true;
  }
  if (game.phase === 'doctor') {
    if (livingRole(game, 'seer').length > 0) setPhase(game, 'seer', now);
    else continueAfterNight(game, now);
    skipEmptyNightPhase(game, now);
    return true;
  }
  if (game.phase === 'seer') {
    continueAfterNight(game, now);
    return true;
  }
  if (game.phase === 'day') {
    game.votes = {};
    setPhase(game, 'vote', now);
    return true;
  }
  if (game.phase === 'vote') {
    continueAfterVote(game, now);
    return true;
  }
  return false;
}

function startGame(game, hostId, now = Date.now()) {
  if (!game || game.gameId !== 'vampire' || game.phase !== 'lobby') return 'Oyun zaten başladı.';
  if (game.hostId !== hostId) return 'Oyunu yalnızca masa sahibi başlatabilir.';
  if (game.players.length < MIN_PLAYERS) {
    return `Oyunu başlatmak için en az ${MIN_PLAYERS} oyuncu gerekir.`;
  }
  if (game.players.length > MAX_PLAYERS) {
    return `Masada en fazla ${MAX_PLAYERS} oyuncu olabilir.`;
  }
  assignRoles(game);
  game.winner = null;
  game.winReason = null;
  game.log = ['Gece çöktü. Roller dağıtıldı.'];
  game.lastNight = null;
  game.lastVote = null;
  game.seerLastResult = null;
  game.nightNumber = 0;
  beginNight(game, now);
  return null;
}

function restartGame(game, hostId, seatedPlayers, now = Date.now()) {
  if (!game || game.gameId !== 'vampire' || game.phase !== 'ended') return 'Oyun henüz bitmedi.';
  if (game.hostId !== hostId) return 'Oyunu yalnızca masa sahibi yeniden başlatabilir.';
  game.phase = 'lobby';
  game.winner = null;
  game.winReason = null;
  game.phaseDeadline = null;
  game.log = [];
  syncLobbyPlayers(game, seatedPlayers);
  return startGame(game, hostId, now);
}

function applyAction(game, socketId, rawAction) {
  if (!game || game.gameId !== 'vampire' || game.winner) return false;
  const actor = playerById(game, socketId);
  if (!actor?.alive) return false;
  const targetId = typeof rawAction?.targetId === 'string' ? rawAction.targetId : '';
  const target = playerById(game, targetId);
  if (!target?.alive) return false;

  if (game.phase === 'vampire') {
    if (actor.role !== 'vampire') return false;
    game.vampireVotes[actor.id] = target.id;
    return true;
  }
  if (game.phase === 'doctor') {
    if (actor.role !== 'doctor') return false;
    game.doctorHeal = target.id;
    return true;
  }
  if (game.phase === 'seer') {
    if (actor.role !== 'seer' || target.id === actor.id) return false;
    game.seerInspect = target.id;
    return true;
  }
  if (game.phase === 'vote') {
    game.votes[actor.id] = target.id;
    return true;
  }
  return false;
}

function markDisconnected(game, playerId) {
  const player = playerById(game, playerId);
  if (!player) return false;
  player.connected = false;
  if (game.phase === 'lobby') {
    game.players = game.players.filter((candidate) => candidate.id !== playerId);
    if (game.hostId === playerId) game.hostId = game.players[0]?.id || null;
    return true;
  }
  if (player.alive) {
    player.alive = false;
    game.log.push(`${player.name} masadan ayrıldı.`);
  }
  if (game.hostId === playerId) {
    const nextHost = game.players.find((candidate) => candidate.connected && candidate.id !== playerId);
    if (nextHost) game.hostId = nextHost.id;
  }
  checkWinner(game);
  return true;
}

function replacePlayerId(game, fromId, toId) {
  if (!game || fromId === toId) return;
  game.players.forEach((player) => {
    if (player.id === fromId) {
      player.id = toId;
      player.connected = true;
    }
  });
  if (game.hostId === fromId) game.hostId = toId;
  const remap = (map) => {
    if (!map || !map[fromId]) return map;
    map[toId] = map[fromId];
    delete map[fromId];
    return map;
  };
  game.vampireVotes = remap(game.vampireVotes);
  game.votes = remap(game.votes);
  if (game.doctorHeal === fromId) game.doctorHeal = toId;
  if (game.seerInspect === fromId) game.seerInspect = toId;
  if (game.seerLastResult?.targetId === fromId) game.seerLastResult.targetId = toId;
  if (game.lastNight?.killedId === fromId) game.lastNight.killedId = toId;
  if (game.lastVote?.lynchedId === fromId) game.lastVote.lynchedId = toId;
}

function publicState(game, viewerId) {
  if (!game) return null;
  const viewer = playerById(game, viewerId);
  const counts = roleCounts(game.players.length);
  const showRoles = game.phase === 'ended' || Boolean(game.winner);
  return {
    gameId: 'vampire',
    phase: game.phase,
    hostId: game.hostId,
    winner: game.winner,
    winReason: game.winReason,
    phaseDeadline: game.phaseDeadline,
    nightNumber: game.nightNumber,
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
    roleCounts: counts,
    myId: viewerId,
    myRole: viewer?.role || null,
    myAlive: viewer ? viewer.alive : false,
    isHost: game.hostId === viewerId,
    lastNight: game.phase === 'lobby' ? null : game.lastNight,
    lastVote: game.phase === 'lobby' ? null : game.lastVote,
    seerResult: viewer?.role === 'seer' ? game.seerLastResult : null,
    log: game.phase === 'lobby' ? [] : game.log.slice(-6),
    selectedTarget: (() => {
      if (game.phase === 'vampire') return game.vampireVotes[viewerId] || null;
      if (game.phase === 'doctor') return viewer?.role === 'doctor' ? game.doctorHeal : null;
      if (game.phase === 'seer') return viewer?.role === 'seer' ? game.seerInspect : null;
      if (game.phase === 'vote') return game.votes[viewerId] || null;
      return null;
    })(),
    players: game.players.map((player) => {
      const isSelf = player.id === viewerId;
      const shareVampire = viewer?.role === 'vampire' && player.role === 'vampire';
      return {
        id: player.id,
        name: player.name,
        alive: player.alive,
        connected: player.connected,
        isSelf,
        isVampireAlly: Boolean(shareVampire && game.phase !== 'lobby'),
        role: showRoles || isSelf || shareVampire ? player.role : null
      };
    })
  };
}

module.exports = {
  MIN_PLAYERS,
  MAX_PLAYERS,
  PHASE_MS,
  ROLE_LABELS,
  roleCounts,
  createLobby,
  syncLobbyPlayers,
  startGame,
  restartGame,
  applyAction,
  advancePhase,
  actorsHaveFinished,
  skipEmptyNightPhase,
  markDisconnected,
  replacePlayerId,
  publicState,
  playerById
};
