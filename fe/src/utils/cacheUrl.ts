/** URLs of the thumbnails and avatars downloaded by the API into `public/cache`. */
export const thumbnailUrl = (videoId: string) => `/cache/thumbnails/${videoId}.jpg`

export const avatarUrl = (channelId: string) => `/cache/avatars/${channelId}.jpg`

export const bannerUrl = (channelId: string) => `/cache/banners/${channelId}.jpg`
