import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'

import SubtitleLanguageSelect from '../components/SubtitleLanguageSelect'
import { useSubtitleLanguage } from '../hooks/useSubtitleLanguage'
import { usePreferences } from '../preferences/usePreferences'
import { hasErrorCode } from '../services/api'
import {
  downloadSubtitle,
  getOpenSubtitlesStatus,
  isSubtitleExists,
  searchSubtitles,
  type SubtitleResult,
  type SubtitleTarget,
} from '../services/opensubtitles'

interface SubtitleSearchPanelProps {
  /** The video the subtitles are for. */
  target: SubtitleTarget
  /** A subtitle was saved beside the video: the player reads its tracks again. */
  onSaved: () => void
  /** Back to the audio and subtitle choices. */
  onBack: () => void
}

/** The text of a note under the form: a refusal, or a saved file. `replace` is the result to save over the old file. */
interface Note {
  ok: boolean
  text: string
  replace?: SubtitleResult
}

/**
 * Inside the player's track menu: looks up the subtitles of the video on OpenSubtitles and saves
 * the chosen one beside the file, synced to it, so it shows up in the menu at once. The page of
 * Subtitles does the same for any downloaded video.
 */
function SubtitleSearchPanel({ target, onSaved, onBack }: SubtitleSearchPanelProps) {
  const { t } = usePreferences()
  // The language is chosen from the list every view with subtitles shares, and is remembered.
  const [language, setLanguage] = useSubtitleLanguage()
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [results, setResults] = useState<SubtitleResult[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [busyFile, setBusyFile] = useState<number | null>(null)
  const [note, setNote] = useState<Note | null>(null)

  useEffect(() => {
    let cancelled = false
    getOpenSubtitlesStatus()
      .then((status) => !cancelled && setConfigured(status.configured))
      .catch(() => !cancelled && setConfigured(false))
    return () => {
      cancelled = true
    }
  }, [])

  const search = async (event: FormEvent) => {
    event.preventDefault()
    setSearching(true)
    setNote(null)
    try {
      setResults(await searchSubtitles(target, language))
    } catch {
      setResults(null)
      setNote({ ok: false, text: t('subtitles.searchFailed') })
    } finally {
      setSearching(false)
    }
  }

  const save = async (result: SubtitleResult, replace: boolean) => {
    setBusyFile(result.file_id)
    setNote(null)
    try {
      const saved = await downloadSubtitle(target, { file_id: result.file_id, language: result.language, replace })
      const remaining = saved.remaining === null ? '' : ` ${t('subtitles.remaining', { count: saved.remaining })}`
      const unsynced = saved.synced ? '' : ` ${t('subtitles.notSynced')}`
      setNote({ ok: true, text: `${t('subtitles.saved', { name: saved.file_name })}${remaining}${unsynced}` })
      onSaved()
    } catch (reason) {
      if (isSubtitleExists(reason)) {
        setNote({ ok: false, text: t('subtitles.exists', { name: result.language }), replace: result })
      } else if (hasErrorCode(reason, 'opensubtitles_limit')) {
        setNote({ ok: false, text: t('subtitles.limit') })
      } else {
        setNote({ ok: false, text: t('subtitles.downloadFailed') })
      }
    } finally {
      setBusyFile(null)
    }
  }

  return (
    <div className="track-search">
      <button type="button" className="track-search__back" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" />
        {t('player.findSubtitles')}
      </button>

      {configured === false && <p className="track-menu__empty">{t('subtitles.notConfigured')}</p>}

      {configured !== false && (
        <form className="track-search__form" onSubmit={(event) => void search(event)}>
          <span className="track-search__label" aria-hidden="true">
            {t('subtitles.languages')}
          </span>
          <div className="track-search__row">
            <SubtitleLanguageSelect value={language} onChange={setLanguage} label={t('subtitles.languages')} />
            <button type="submit" className="track-search__action" disabled={searching || configured === null}>
              {searching ? t('subtitles.searching') : t('subtitles.search')}
            </button>
          </div>
        </form>
      )}

      {note && (
        <div className={note.ok ? 'track-search__note' : 'track-search__note track-search__note--error'} role="status">
          <span>{note.text}</span>
          {note.replace && (
            <button
              type="button"
              className="track-search__action"
              disabled={busyFile !== null}
              onClick={() => void save(note.replace as SubtitleResult, true)}
            >
              {t('subtitles.replace')}
            </button>
          )}
        </div>
      )}

      {results !== null && results.length === 0 && <p className="track-menu__empty">{t('subtitles.noResults')}</p>}

      {results !== null && results.length > 0 && (
        <ul className="track-search__results">
          {results.map((result) => (
            <li key={result.file_id} className="track-search__result">
              <span className="track-search__language">{result.language}</span>
              <span className="track-search__release">
                {result.release ?? result.file_name ?? ''}
                <span className="track-search__tags">
                  {result.moviehash_match && <span className="track-search__badge">{t('subtitles.hashMatch')}</span>}
                  {result.from_trusted && <span className="track-search__tag">{t('subtitles.trusted')}</span>}
                  {result.hearing_impaired && <span className="track-search__tag">{t('subtitles.hearing')}</span>}
                  {result.machine_translated && <span className="track-search__tag">{t('subtitles.machine')}</span>}
                  <span className="track-search__tag">{t('subtitles.downloads', { count: result.downloads })}</span>
                </span>
              </span>
              <button
                type="button"
                className="track-search__action"
                disabled={busyFile !== null}
                onClick={() => void save(result, false)}
              >
                {busyFile === result.file_id ? t('subtitles.searching') : t('subtitles.download')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default SubtitleSearchPanel
