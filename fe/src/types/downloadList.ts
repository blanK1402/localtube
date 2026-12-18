/** A download list: a name and the database ids of the channels it presets for a download. */
export interface DownloadList {
  id: number
  name: string
  channel_ids: number[]
}
