import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildClimaxMarker,
  getClimaxMarks,
  getClimaxMarksKey,
  initClimaxWatch,
} from '../src/climax.js'
import { getMusicDataKey } from '../src/musicdata.js'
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

test('getClimaxMarks：宿主无高潮数据或字段非法时返回空数组', () => {
  assert.deepEqual(getClimaxMarks({}), [])
  assert.deepEqual(getClimaxMarks({ stores: { player: { climaxMarks: null } } }), [])
  assert.deepEqual(getClimaxMarks({ stores: { player: { climaxMarks: [{ start: 'x', end: 0.5 }] } } }), [])
})

test('getClimaxMarks：按开始位置升序，key 随标记内容变化', () => {
  const ctx = createContext([{ start: 0.5, end: 0.6 }, { start: 0.2, end: 0.4 }])
  assert.deepEqual(getClimaxMarks(ctx), [{ start: 0.2, end: 0.4 }, { start: 0.5, end: 0.6 }])
  assert.equal(getClimaxMarksKey(ctx), '0.2:0.4,0.5:0.6')

  ctx.stores.player.climaxMarks = []
  assert.equal(getClimaxMarksKey(ctx), '')
})

test('buildClimaxMarker：时长比例换算为毫秒，多段取最早一段', () => {
  const ctx = createContext([{ start: 0.5, end: 0.6 }, { start: 0.2, end: 0.4 }])
  assert.deepEqual(buildClimaxMarker(ctx, snapshot), { position_start: 48000, position_end: 96000 })
})

test('buildClimaxMarker：end 等于 start 时只下发单点', () => {
  const ctx = createContext([{ start: 0.3, end: 0.3 }])
  assert.deepEqual(buildClimaxMarker(ctx, snapshot), { position_start: 72000 })
})

test('buildClimaxMarker：曲目时长缺失时回退 store 的 duration', () => {
  const ctx = createContext([{ start: 0.25, end: 0.5 }])
  ctx.stores.player.currentTrackSnapshot = { hash: 'hashA' }
  ctx.stores.player.duration = 100
  assert.deepEqual(buildClimaxMarker(ctx, snapshot), { position_start: 25000, position_end: 50000 })
})

test('buildClimaxMarker：无标记、快照仍是上一首或时长未知时不下发', () => {
  const ctx = createContext([{ start: 0.25, end: 0.5 }])
  ctx.stores.player.currentTrackSnapshot = { hash: 'hashB' }
  // 最新快照还停留在上一首（hashA）：标记归属 store 当前曲目，不能下发
  assert.equal(buildClimaxMarker(ctx, { playback: { lyricHash: 'hashA' } }), null)
  // 时长未知无法换算
  assert.equal(buildClimaxMarker(ctx, { playback: { lyricHash: 'hashB' } }), null)

  ctx.stores.player.climaxMarks = []
  assert.equal(buildClimaxMarker(ctx, { playback: { lyricHash: 'hashB' } }), null)
})

test('getMusicDataKey：高潮标记变化时去重键随之变化', () => {
  const ctx = createContext([])
  const withoutMarks = getMusicDataKey(ctx, snapshot)

  ctx.stores.player.climaxMarks = [{ start: 0.25, end: 0.5 }]
  const withMarks = getMusicDataKey(ctx, snapshot)

  assert.notEqual(withMarks, withoutMarks)
  assert.ok(withMarks.endsWith(':0.25:0.5'), withMarks)
})

// isWsOpen 依赖全局 WebSocket，旧版 Node 没有该全局时跳过
test('initClimaxWatch：标记到位时补发 MusicData，被清空或已发过时不补发', { skip: typeof WebSocket === 'undefined' }, async () => {
  const sent = []
  const state = createState()
  state.ws = { readyState: WebSocket.OPEN, send: raw => sent.push(JSON.parse(raw)) }
  state.latestSnapshot = snapshot
  const ctx = createContext([])

  const watchers = []
  initClimaxWatch(state, { ...ctx, vue: { watch: (getter, callback) => watchers.push({ getter, callback }) } })
  assert.equal(watchers.length, 1)
  assert.equal(watchers[0].getter(), '')

  // 标记被清空：切歌由快照分支发送、获取失败则保持无标记，都不补发
  watchers[0].callback('', '0.25:0.5')
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(sent.length, 0)

  ctx.stores.player.climaxMarks = [{ start: 0.25, end: 0.5 }]
  watchers[0].callback('0.25:0.5', '')
  await new Promise(resolve => setTimeout(resolve, 10))

  assert.equal(sent.length, 1)
  assert.equal(sent[0].type, 'MusicData')
  assert.deepEqual(sent[0].payload.Metadata.Marker, { position_start: 60000, position_end: 120000 })

  // 快照分支已按去重键抢先发过：这里不再重复发送
  ctx.stores.player.climaxMarks = [{ start: 0.3, end: 0.6 }]
  state.lastSentMusicDataKey = getMusicDataKey(ctx, snapshot)
  watchers[0].callback('0.3:0.6', '0.25:0.5')
  await new Promise(resolve => setTimeout(resolve, 10))
  assert.equal(sent.length, 1, `不应重复发送，实际收到 ${sent.length} 条`)
})

test('initClimaxWatch：宿主没有 watch 能力时不注册', () => {
  const state = createState()
  initClimaxWatch(state, {})
  assert.equal(state.unsubClimaxWatch, null)
})
