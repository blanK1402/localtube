import DownloadsModule from '../components/DownloadsModule'
import PageColumn from '../components/PageColumn'
import PageHeader from '../components/PageHeader'
import YoutubeTransferLimits from '../components/YoutubeTransferLimits'
import { usePreferences } from '../preferences/usePreferences'

/** Downloads page, `/downloads`: start downloads and manage the ones stored on the backend. */
function DownloadsPage() {
  const { t } = usePreferences()

  return (
    <PageColumn>
      <PageHeader title={t('downloads.title')} action={<YoutubeTransferLimits />} />
      <DownloadsModule />
    </PageColumn>
  )
}

export default DownloadsPage
