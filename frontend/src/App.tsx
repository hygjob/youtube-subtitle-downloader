import { useState } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import * as Tooltip from '@radix-ui/react-tooltip'
import * as Toast from '@radix-ui/react-toast'
import { 
  DownloadIcon, 
  ClipboardCopyIcon, 
  CheckIcon,
  Cross2Icon,
  PlayIcon
} from '@radix-ui/react-icons'
import './App.css'

interface TranscriptSegment {
  timestamp: string
  offsetSeconds: number
  duration: number
  text: string
}

interface TranscriptResponse {
  videoId: string
  transcript: TranscriptSegment[]
  plainText: string
  timestampedText: string
  totalSegments: number
  captionType?: string
}

const App = () => {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<TranscriptResponse | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [toastOpen, setToastOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState('')

  const showToast = (message: string) => {
    setToastMessage(message)
    setToastOpen(true)
  }

  const fetchTranscript = async () => {
    if (!url.trim()) {
      setError('Please enter a YouTube URL')
      return
    }

    setLoading(true)
    setError(null)
    setData(null)

    try {
      const response = await fetch('/api/transcript', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() })
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to fetch subtitles')
      }

      setData(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred')
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !loading) {
      fetchTranscript()
    }
  }

  const copyToClipboard = async (text: string, type: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(type)
      showToast(`${type} copied to clipboard!`)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      showToast('Failed to copy to clipboard')
    }
  }

  const downloadFile = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    showToast(`Downloaded ${filename}`)
  }

  return (
    <Toast.Provider swipeDirection="right">
      <Tooltip.Provider delayDuration={300}>
        <div className="app">
          {/* Background effects */}
          <div className="bg-glow" />
          <div className="bg-grid" />
          
          <main className="main-content">
            {/* Hero Section */}
            <header className="hero">
              <div className="hero-icon">
                <PlayIcon width={32} height={32} />
              </div>
              <h1 className="hero-title">
                YouTube <span className="gradient-text">Subtitle</span> Downloader
              </h1>
              <p className="hero-subtitle">
                Extract English subtitles from any YouTube video instantly
              </p>
            </header>

            {/* Input Section */}
            <section className="input-section">
              <div className="input-container">
                <input
                  type="text"
                  className="url-input"
                  placeholder="Paste YouTube URL here..."
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={loading}
                />
                <button 
                  className="fetch-button"
                  onClick={fetchTranscript}
                  disabled={loading}
                >
                  {loading ? (
                    <span className="loading-spinner" />
                  ) : (
                    <>
                      <DownloadIcon />
                      <span>Get Subtitles</span>
                    </>
                  )}
                </button>
              </div>
              
              {error && (
                <div className="error-message animate-fade-in">
                  <Cross2Icon />
                  <span>{error}</span>
                </div>
              )}
            </section>

            {/* Results Section */}
            {data && (
              <section className="results-section animate-fade-in">
                <div className="results-header">
                  <div className="video-info">
                    <img 
                      src={`https://img.youtube.com/vi/${data.videoId}/mqdefault.jpg`}
                      alt="Video thumbnail"
                      className="video-thumbnail"
                    />
                    <div className="video-meta">
                      <span className="segment-count">
                        {data.totalSegments} segments extracted
                        {data.captionType && <span className="caption-type"> • {data.captionType}</span>}
                      </span>
                      <a 
                        href={`https://youtube.com/watch?v=${data.videoId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="video-link"
                      >
                        Open in YouTube →
                      </a>
                    </div>
                  </div>
                  
                  <div className="action-buttons">
                    <Tooltip.Root>
                      <Tooltip.Trigger asChild>
                        <button 
                          className="icon-button"
                          onClick={() => copyToClipboard(data.plainText, 'Plain text')}
                        >
                          {copied === 'Plain text' ? <CheckIcon /> : <ClipboardCopyIcon />}
                        </button>
                      </Tooltip.Trigger>
                      <Tooltip.Portal>
                        <Tooltip.Content className="tooltip-content" sideOffset={5}>
                          Copy plain text
                          <Tooltip.Arrow className="tooltip-arrow" />
                        </Tooltip.Content>
                      </Tooltip.Portal>
                    </Tooltip.Root>
                    
                    <Tooltip.Root>
                      <Tooltip.Trigger asChild>
                        <button 
                          className="icon-button accent"
                          onClick={() => downloadFile(data.timestampedText, `subtitles-${data.videoId}.txt`)}
                        >
                          <DownloadIcon />
                        </button>
                      </Tooltip.Trigger>
                      <Tooltip.Portal>
                        <Tooltip.Content className="tooltip-content" sideOffset={5}>
                          Download with timestamps
                          <Tooltip.Arrow className="tooltip-arrow" />
                        </Tooltip.Content>
                      </Tooltip.Portal>
                    </Tooltip.Root>
                  </div>
                </div>

                <Tabs.Root className="tabs-root" defaultValue="timestamped">
                  <Tabs.List className="tabs-list">
                    <Tabs.Trigger className="tabs-trigger" value="timestamped">
                      Timestamped
                    </Tabs.Trigger>
                    <Tabs.Trigger className="tabs-trigger" value="segments">
                      Segments
                    </Tabs.Trigger>
                    <Tabs.Trigger className="tabs-trigger" value="plain">
                      Plain Text
                    </Tabs.Trigger>
                  </Tabs.List>

                  <Tabs.Content className="tabs-content" value="timestamped">
                    <div className="transcript-box">
                      <pre className="transcript-text">{data.timestampedText}</pre>
                    </div>
                  </Tabs.Content>

                  <Tabs.Content className="tabs-content" value="segments">
                    <div className="segments-list">
                      {data.transcript.map((segment, index) => (
                        <div key={index} className="segment-item">
                          <span className="segment-time">{segment.timestamp}</span>
                          <span className="segment-text">{segment.text}</span>
                        </div>
                      ))}
                    </div>
                  </Tabs.Content>

                  <Tabs.Content className="tabs-content" value="plain">
                    <div className="transcript-box">
                      <p className="transcript-text plain">{data.plainText}</p>
                    </div>
                  </Tabs.Content>
                </Tabs.Root>
              </section>
            )}
          </main>

          <footer className="footer">
            <p>Made with <span className="heart">♥</span> for content creators</p>
          </footer>
        </div>
      </Tooltip.Provider>

      <Toast.Root className="toast-root" open={toastOpen} onOpenChange={setToastOpen}>
        <Toast.Description className="toast-description">
          {toastMessage}
        </Toast.Description>
      </Toast.Root>
      <Toast.Viewport className="toast-viewport" />
    </Toast.Provider>
  )
}

export default App

