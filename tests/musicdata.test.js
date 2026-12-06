import assert from 'node:assert/strict'
import test from 'node:test'

import { buildMusicDataPayload } from '../src/musicdata.js'
import { createState } from '../src/state.js'

function createContext(climaxMarks) {
  return {
    stores: {
      player: {
        currentTrackSnapshot: { hash: 'hashA', duration: 240 },
        climaxMarks,
      },
    },
  }
}

const snapshot = { playback: { lyricHash: 'hashA', title: '歌名A', artist: '歌手A' }, lyric: { lines: [] } }

test('buildMusicDataPayload：有高潮标记时下发 Marker，无标记时不下发该字段', async () => {
  const state = createState()
  const ctx = createContext([{ start: 0.25, end: 0.5 }])

  const withMarker = await buildMusicDataPayload(state, ctx, snapshot)
  assert.deepEqual(withMarker.Metadata.Marker, { position_start: 60000, position_end: 120000 })

  ctx.stores.player.climaxMarks = []
  const withoutMarker = await buildMusicDataPayload(state, ctx, snapshot)
  assert.equal('Marker' in withoutMarker.Metadata, false)
})
