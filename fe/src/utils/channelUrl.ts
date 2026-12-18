/** Path of the channel page in the app, from the YouTube id of the channel. */
export const channelPagePath = (channelId: string) => `/channels/${encodeURIComponent(channelId)}`
