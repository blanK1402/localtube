import { apiSend } from './api'

export const ALGORITHM_PATH = '/algorithm'

/** Parameters of the rate algorithm. Each field is a number. */
export interface Algorithm {
  weight_follow: number
  weight_watched_seconds: number
  weight_like: number
  weight_dislike: number
  watched_max: number
  watched_saturation: number
  /** Null: automatic. */
  new_channel_rate_video: number | null
  new_channel_rate_short: number | null
  new_channel_rate_video_effective: number
  new_channel_rate_short_effective: number
}

/** The parameters that can be saved one by one, with the key the API uses. */
export type AlgorithmName = Exclude<keyof Algorithm, `${string}_effective`>

/** Saves one parameter. Null clears a new-channel rate, the only ones that can be cleared. */
export function saveAlgorithmParameter(name: AlgorithmName, value: number | null): Promise<Algorithm> {
  return apiSend<Algorithm>(ALGORITHM_PATH, { method: 'PUT', body: JSON.stringify({ name, value }) })
}
