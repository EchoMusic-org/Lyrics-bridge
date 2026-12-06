import { sendMusicData } from './musicdata.js'
import { getCurrentTrackForSnapshot } from './track.js'
import { toMilliseconds, unwrapValue } from './utils.js'
import { isWsOpen } from './websocket.js'

// 宿主高潮标记（ctx.stores.player.climaxMarks）：[{ start, end }]，取值为相对歌曲时长的
// 比例（0~1），end 等于 start 表示只有一个点。按开始位置升序返回
export function getClimaxMarks(ctx) {
  try {
    const marks = unwrapValue(ctx?.stores?.player?.climaxMarks)
    if (!Array.isArray(marks)) return []
    return marks
      .filter(mark => Number.isFinite(Number(mark?.start)) && Number(mark.start) >= 0)
      .sort((a, b) => a.start - b.start)
  } catch {
    return []
  }
}

export function getClimaxMarksKey(ctx) {
  return getClimaxMarks(ctx).map(mark => `${mark.start}:${mark.end}`).join(',')
}

// 协议 Marker 只承载一段高潮，多段时取最早的一段；宿主存的是时长比例，需换算回毫秒
export function buildClimaxMarker(ctx, snapshot) {
  const marks = getClimaxMarks(ctx)
  // 标记归属 store 的当前曲目：最新快照还停留在上一首时不下发，避免贴到错误的歌上
  const track = marks.length > 0 ? getCurrentTrackForSnapshot(ctx, snapshot) : null
  if (!track) return null

  const durationMs = toMilliseconds(track.duration || ctx?.stores?.player?.duration)
  if (!(durationMs > 0)) return null

  const startMs = Math.round(marks[0].start * durationMs)
  const endMs = Math.round(marks[0].end * durationMs)
  const marker = {}
  if (startMs > 0) marker.position_start = startMs
  if (endMs > startMs) marker.position_end = endMs
  return Object.keys(marker).length > 0 ? marker : null
}

// 高潮标记在切歌后由宿主异步获取，到位时补发一次完整 MusicData
export function initClimaxWatch(state, ctx) {
  if (typeof ctx.vue?.watch !== 'function') return

  state.unsubClimaxWatch = ctx.vue.watch(
    () => getClimaxMarksKey(ctx),
    (nextKey, previousKey) => {
      if (state.disposed || !isWsOpen(state)) return
      // 标记被清空发生在切歌或获取失败时：切歌由快照分支发送，失败则保持无标记，都无需补发
      if (!nextKey || nextKey === previousKey) return
      // 不强制发送：标记已计入 MusicData 去重键，快照分支抢先发过时这里直接跳过
      void sendMusicData(state, ctx, { reason: 'climax-change' })
    },
  )
}
