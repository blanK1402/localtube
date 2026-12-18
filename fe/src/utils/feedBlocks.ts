import { splitVideos } from './splitVideos'
import type { Video } from '../types/video'

/**
 * Groups the long videos, in the order they came in, into blocks of `longsPerBlock` videos. A
 * block is complete when it is full; while the feed still has pages to load, an incomplete last
 * block is held back (`complete` false).
 */
export function feedBlocks(videos: Video[], longsPerBlock: number, complete: boolean): Video[][] {
  const { longVideos } = splitVideos(videos)
  const blocks: Video[][] = []
  for (let index = 0; ; index += 1) {
    const longs = longVideos.slice(index * longsPerBlock, (index + 1) * longsPerBlock)
    if (longs.length === 0) {
      break
    }
    if (!complete && longs.length !== longsPerBlock) {
      break
    }
    blocks.push(longs)
  }
  return blocks
}
