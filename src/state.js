export function createState() {
  return {
    ws: null,
    seekWs: null,
    pingTimer: null,
    seekTimer: null,
    reconnectTimer: null,
    connecting: false,
    seekConnecting: false,
    seekInterval: 0,
    seekSyncToken: 0,
    seq: 0,
    unsubNowPlaying: null,
    unsubFavoriteWatch: null,
    unsubVolumeWatch: null,
    unsubPlayModeWatch: null,
    unsubClimaxWatch: null,
    latestSnapshot: null,
    lastTrackKey: '',
    lastSentMusicDataKey: '',
    lastSentFavoriteStateKey: '',
    lastSentVolumeKey: '',
    lastSentPlayModeKey: '',
    lastIsPlaying: false,
    lastPositionMs: 0,
    lastPositionTimestamp: 0,
    lastSeekGeneration: null,
    lastServerSeekTriggered: false,
    serverSeekClearTimer: null,
    helperPids: [],
    disposed: false,
    coverBase64Cache: new Map(),
    coverInflight: new Map(),
  }
}

export function nextSeq(state) {
  state.seq += 1
  return state.seq
}
