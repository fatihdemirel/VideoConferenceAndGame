const vampirePhaseEl = document.getElementById('vampirePhase');
const vampireTimerEl = document.getElementById('vampireTimer');
const vampireStatusEl = document.getElementById('vampireStatus');
const vampireRoleEl = document.getElementById('vampireRole');
const vampirePlayersEl = document.getElementById('vampirePlayers');
const vampireLogEl = document.getElementById('vampireLog');
const vampireStartBtn = document.getElementById('vampireStartBtn');
const vampireResetBtn = document.getElementById('vampireResetBtn');

let vampireState = null;

const VAMPIRE_PHASE_LABELS = {
  lobby: 'Bekleme',
  vampire: 'Gece · Vampirler',
  doctor: 'Gece · Doktor',
  seer: 'Gece · Kahin',
  day: 'Gündüz',
  vote: 'Gündüz · Oylama',
  ended: 'Oyun bitti'
};

const VAMPIRE_ROLE_LABELS = {
  vampire: 'Vampir',
  villager: 'Köylü',
  doctor: 'Doktor',
  seer: 'Kahin'
};

function vampireRemainingMs(state) {
  if (!state?.phaseDeadline) return 0;
  return Math.max(0, state.phaseDeadline - Date.now());
}

function updateVampireTimerDisplay() {
  if (!vampireTimerEl) return;
  const remaining = vampireRemainingMs(vampireState);
  if (!vampireState?.phaseDeadline || vampireState.phase === 'lobby' || vampireState.phase === 'ended') {
    vampireTimerEl.textContent = '--:--';
    vampireTimerEl.classList.remove('is-low');
    return;
  }
  const totalSeconds = Math.ceil(remaining / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  vampireTimerEl.textContent = `${minutes}:${String(seconds).padStart(2, '0')}`;
  vampireTimerEl.classList.toggle('is-low', remaining <= 10_000);
}

setInterval(updateVampireTimerDisplay, 200);

function vampireCanAct(state) {
  if (!state || !state.myAlive || state.winner) return false;
  if (state.phase === 'vampire') return state.myRole === 'vampire';
  if (state.phase === 'doctor') return state.myRole === 'doctor';
  if (state.phase === 'seer') return state.myRole === 'seer';
  if (state.phase === 'vote') return true;
  return false;
}

function vampireStatusText(state) {
  if (!state) return 'Oyuncular bekleniyor...';
  if (state.phase === 'lobby') {
    const need = Math.max(0, (state.minPlayers || 4) - state.players.length);
    if (state.isHost) {
      return need > 0
        ? `Oyuncular bekleniyor · başlatmak için ${need} kişi daha`
        : 'Oyuncular hazır. Oyunu başlatabilirsin.';
    }
    return need > 0
      ? 'Masa sahibi oyuncuların gelmesini bekliyor.'
      : 'Masa sahibi oyunu başlatabilir.';
  }
  if (state.winner === 'vampires') return `Vampirler kazandı. ${state.winReason || ''}`;
  if (state.winner === 'villagers') return `Köylüler kazandı. ${state.winReason || ''}`;
  if (state.phase === 'day') {
    return state.lastNight?.message || 'Gündüz oldu. Tartışın.';
  }
  if (state.phase === 'vote') return 'Kimi asmak istediğinizi seçin.';
  if (state.phase === 'vampire') {
    return state.myRole === 'vampire' && state.myAlive
      ? 'Bir köylü seç ve ısır.'
      : 'Gece... vampirler avlanıyor.';
  }
  if (state.phase === 'doctor') {
    return state.myRole === 'doctor' && state.myAlive
      ? 'Bu gece kimi koruyacaksın?'
      : 'Gece... doktor birini koruyor.';
  }
  if (state.phase === 'seer') {
    return state.myRole === 'seer' && state.myAlive
      ? 'Kimin rolünü öğrenmek istiyorsun?'
      : 'Gece... kahin bakıyor.';
  }
  return VAMPIRE_PHASE_LABELS[state.phase] || 'Oyun';
}

function attachVampireMedia(tile, playerId, isSelf) {
  const video = tile.querySelector('video');
  const placeholder = tile.querySelector('.vampire-placeholder');
  const stream = isSelf ? localStream : remoteStreams[playerId];
  const hasVideo = isSelf
    ? stream?.getVideoTracks().some((track) => track.enabled)
    : stream?.getVideoTracks().some((track) => !track.muted);
  if (hasVideo && stream) {
    video.srcObject = stream;
    video.classList.remove('hidden');
    placeholder.classList.add('hidden');
    video.play().catch(() => {});
  } else {
    video.srcObject = isSelf && stream ? stream : null;
    video.classList.add('hidden');
    placeholder.classList.remove('hidden');
  }
}

function syncVampireMediaTiles() {
  vampirePlayersEl?.querySelectorAll('.vampire-player[data-player-id]').forEach((tile) => {
    attachVampireMedia(tile, tile.dataset.playerId, tile.classList.contains('is-self'));
  });
  syncVampireMediaButtons();
}

function syncVampireMediaButtons() {
  const hasAudio = localStream?.getAudioTracks().length > 0;
  const hasVideo = localStream?.getVideoTracks().length > 0;
  const muteIsOff = !hasAudio || isMuted;
  const videoIsOff = !hasVideo || isVideoOff;
  vampirePlayersEl?.querySelectorAll('[data-vampire-media="audio"]').forEach((button) => {
    button.classList.toggle('is-off', muteIsOff);
    button.setAttribute('aria-pressed', String(!muteIsOff));
    button.title = muteIsOff ? 'Mikrofonu aç' : 'Mikrofonu kapat';
  });
  vampirePlayersEl?.querySelectorAll('[data-vampire-media="video"]').forEach((button) => {
    button.classList.toggle('is-off', videoIsOff);
    button.setAttribute('aria-pressed', String(!videoIsOff));
    button.title = videoIsOff ? 'Kamerayı aç' : 'Kamerayı kapat';
  });
}

function renderVampireState(state) {
  vampireState = state;
  if (!vampirePhaseEl || !vampirePlayersEl) return;
  const phase = state?.phase || 'lobby';
  const gameActiveVampire = document.getElementById('gameActiveVampire');
  gameActiveVampire?.classList.toggle('is-night', ['vampire', 'doctor', 'seer'].includes(phase));
  gameActiveVampire?.classList.toggle('is-day', ['day', 'vote'].includes(phase));
  vampirePhaseEl.textContent = VAMPIRE_PHASE_LABELS[phase] || 'Bekleme';
  if (vampireRoleEl) {
    vampireRoleEl.textContent = state?.myRole
      ? `Rolün: ${VAMPIRE_ROLE_LABELS[state.myRole]}`
      : state?.phase === 'lobby'
        ? `${state.players?.length || 0} / ${state.maxPlayers || 12} oyuncu`
        : 'Rolün gizli';
    vampireRoleEl.classList.toggle('hidden', !state);
  }
  if (vampireStatusEl) vampireStatusEl.textContent = vampireStatusText(state);
  vampireStartBtn?.classList.toggle(
    'hidden',
    !(state?.phase === 'lobby' && state.isHost && (state.players?.length || 0) >= (state.minPlayers || 4))
  );
  vampireResetBtn?.classList.toggle('hidden', !(state?.phase === 'ended' && state.isHost));
  updateVampireTimerDisplay();

  const canAct = vampireCanAct(state);
  const fragment = document.createDocumentFragment();
  (state?.players || []).forEach((player) => {
    const tile = document.createElement('article');
    tile.className = 'vampire-player';
    tile.dataset.playerId = player.id;
    tile.classList.toggle('is-self', player.isSelf);
    tile.classList.toggle('is-dead', !player.alive);
    tile.classList.toggle('is-selected', state.selectedTarget === player.id);
    tile.classList.toggle('is-ally', player.isVampireAlly && !player.isSelf);
    tile.classList.toggle('is-targetable', canAct && player.alive && !(state.phase === 'seer' && player.isSelf));

    const frame = document.createElement('div');
    frame.className = 'vampire-player-frame';
    const video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = player.isSelf;
    const placeholder = document.createElement('div');
    placeholder.className = 'vampire-placeholder';
    placeholder.innerHTML = `<span>${(player.name || '?').charAt(0).toUpperCase()}</span>`;
    frame.append(video, placeholder);

    const body = document.createElement('div');
    body.className = 'vampire-player-body';
    const name = document.createElement('strong');
    name.textContent = player.isSelf ? `${player.name} (sen)` : player.name;
    const meta = document.createElement('span');
    const bits = [];
    if (!player.alive) bits.push('Ölü');
    else if (!player.connected) bits.push('Bağlantı yok');
    if (player.role) bits.push(VAMPIRE_ROLE_LABELS[player.role] || player.role);
    else if (player.isVampireAlly) bits.push('Vampir');
    meta.textContent = bits.join(' · ') || 'Köyde';
    body.append(name, meta);

    if (player.isSelf) {
      const controls = document.createElement('div');
      controls.className = 'vampire-media-controls';
      controls.innerHTML = `
        <button type="button" class="btn btn-icon media-control" data-vampire-media="audio" aria-label="Mikrofon">🎤</button>
        <button type="button" class="btn btn-icon media-control" data-vampire-media="video" aria-label="Kamera">📷</button>
      `;
      body.append(controls);
    }

    tile.append(frame, body);
    fragment.append(tile);
    attachVampireMedia(tile, player.id, player.isSelf);
  });
  vampirePlayersEl.replaceChildren(fragment);
  syncVampireMediaButtons();

  if (vampireLogEl) {
    const lines = [];
    if (state?.seerResult && state.myRole === 'seer') {
      const inspected = state.players.find((player) => player.id === state.seerResult.targetId);
      lines.push(
        `Kahin: ${inspected?.name || 'Oyuncu'} ${state.seerResult.isVampire ? 'vampir' : 'vampir değil'}.`
      );
    }
    (state?.log || []).forEach((entry) => lines.push(entry));
    vampireLogEl.textContent = lines.slice(-4).join('\n');
  }
}

vampirePlayersEl?.addEventListener('click', (event) => {
  const mediaButton = event.target.closest('[data-vampire-media]');
  if (mediaButton) {
    event.preventDefault();
    if (mediaButton.dataset.vampireMedia === 'audio') toggleMuteBtn?.click();
    else toggleVideoBtn?.click();
    return;
  }
  const tile = event.target.closest('.vampire-player.is-targetable');
  if (!tile || !vampireState || !currentRoomId) return;
  socket.emit('game-vampire-action', { targetId: tile.dataset.playerId });
});

vampireStartBtn?.addEventListener('click', () => {
  if (currentRoomId) socket.emit('vampire-start');
});

vampireResetBtn?.addEventListener('click', () => {
  if (currentRoomId) socket.emit('vampire-restart');
});
