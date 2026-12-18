/**
 * Heights offered for a download, in order. The server has the same list (DOWNLOAD_QUALITIES in
 * app/services/ytdlp_options.py): a download takes the best format at or below the height chosen.
 */
export const DOWNLOAD_QUALITIES = [144, 240, 360, 480, 720, 1080]
