import { useEffect, useRef, useState } from 'react'
import { Mic, Square } from 'lucide-react'
import { Button } from '@/components/ui'
import { t } from '@/i18n'

/** The browser's speech recognition, where there is one (Chrome, Edge, Safari). */
function recognitionClass() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null
}

/**
 * Speak instead of typing (V2 Phase 3E). The words go into the text box,
 * where they can be read and corrected before anything uses them; nothing is
 * submitted by voice.
 *
 * The microphone is asked for only when the person presses Start. Where the
 * browser has no speech recognition the button is not offered, and typing
 * works as before. In Chrome the audio is processed by the browser's own
 * speech service (Google); the page says so.
 *
 * @param {Object} props
 * @param {(text: string) => void} props.onText  Called with the words heard so far, to append.
 */
export function VoiceInput({ onText }) {
  const Recognition = recognitionClass()
  const [lang, setLang] = useState('fil-PH')
  const [listening, setListening] = useState(false)
  const [problem, setProblem] = useState(null)
  const recognition = useRef(null)
  // The latest callback: results arrive long after Speak was pressed, and the
  // text they add to may have changed since (Guided Journey, 2026-11-16).
  const onTextRef = useRef(onText)
  useEffect(() => {
    onTextRef.current = onText
  }, [onText])

  useEffect(() => () => recognition.current?.abort(), [])

  if (!Recognition) {
    return <p className="text-sm text-fg-muted">{t('aiAssist.voice.unavailable')}</p>
  }

  const start = () => {
    setProblem(null)
    const r = new Recognition()
    r.lang = lang
    r.interimResults = false
    r.continuous = true
    r.onresult = (event) => {
      const heard = Array.from(event.results).slice(event.resultIndex)
        .filter((result) => result.isFinal).map((result) => result[0].transcript).join(' ').trim()
      if (heard) onTextRef.current(heard)
    }
    r.onerror = (event) => {
      setProblem(event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? t('aiAssist.voice.denied') : t('aiAssist.voice.failed'))
      setListening(false)
    }
    r.onend = () => setListening(false)
    recognition.current = r
    r.start()
    setListening(true)
  }

  const stop = () => {
    recognition.current?.stop()
    setListening(false)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {listening ? (
          <Button type="button" size="sm" variant="secondary" onClick={stop}>
            <Square size={14} aria-hidden="true" />
            {t('aiAssist.voice.stop')}
          </Button>
        ) : (
          <Button type="button" size="sm" variant="secondary" onClick={start}>
            <Mic size={14} aria-hidden="true" />
            {t('aiAssist.voice.start')}
          </Button>
        )}
        <label className="flex items-center gap-1.5 text-sm text-fg-muted">
          {t('aiAssist.voice.language')}
          <select
            className="rounded-control border border-border bg-panel px-2 py-1 text-sm text-fg pointer-coarse:min-h-11"
            value={lang}
            disabled={listening}
            onChange={(event) => setLang(event.target.value)}
          >
            <option value="fil-PH">{t('aiAssist.voice.filipino')}</option>
            <option value="en-PH">{t('aiAssist.voice.english')}</option>
          </select>
        </label>
        {listening && <span role="status" className="text-sm font-semibold text-brand">{t('aiAssist.voice.listening')}</span>}
      </div>
      {problem && <p role="alert" className="text-sm text-danger">{problem}</p>}
      <p className="text-xs text-fg-muted">{t('aiAssist.voice.privacy')}</p>
    </div>
  )
}
