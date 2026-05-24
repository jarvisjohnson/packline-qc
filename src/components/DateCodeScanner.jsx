import { useState, useRef, useCallback, useEffect } from 'react'
import { createWorker } from 'tesseract.js'
import heic2any from 'heic2any'
import { format } from 'date-fns'
import { addDateCode, getDateCodes } from '../store'

function LiveCamera({ onCapture, onClose }) {
  const videoRef = useRef()
  const canvasRef = useRef()
  const streamRef = useRef(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        })
        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return }
        streamRef.current = stream
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          video.onloadedmetadata = () => { video.play().then(() => setReady(true)) }
        }
      } catch (err) {
        setError(err.name === 'NotAllowedError'
          ? 'Camera access denied. Please allow camera permissions.'
          : `Camera error: ${err.message}`)
      }
    }
    start()
    return () => { cancelled = true; streamRef.current?.getTracks().forEach(t => t.stop()) }
  }, [])

  function capture() {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || video.readyState < 2) return
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    streamRef.current?.getTracks().forEach(t => t.stop())
    onCapture(canvas.toDataURL('image/jpeg', 0.9))
  }

  if (error) {
    return (
      <div className="rounded-lg p-6 text-center space-y-3" style={{ background: 'var(--color-surface)', border: '1px solid color-mix(in srgb, var(--color-status-fail) 30%, var(--color-border))' }}>
        <div className="text-sm font-semibold text-[var(--color-status-fail)] uppercase tracking-wider">ACCESS DENIED</div>
        <p className="text-sm text-[var(--color-status-fail)]">{error}</p>
        <button onClick={onClose} className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer">Use file upload instead</button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="relative rounded-lg overflow-hidden" style={{ background: '#000' }}>
        <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-[60vh] object-contain" style={{ minHeight: '240px' }} />
        {ready && (
          <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-20 border-2 rounded-lg" style={{ borderColor: 'color-mix(in srgb, var(--color-accent) 60%, transparent)' }} />
            <div className="absolute bottom-3 left-0 right-0 text-center text-xs" style={{ color: 'color-mix(in srgb, var(--color-accent) 70%, transparent)' }}>Align date code in the box</div>
          </div>
        )}
        {!ready && (
          <div className="flex items-center justify-center py-24 text-[var(--color-text-muted)]">
            <div className="w-5 h-5 border-2 border-[var(--color-text-muted)] border-t-transparent rounded-full animate-spin mr-3" />Starting camera...
          </div>
        )}
      </div>
      <canvas ref={canvasRef} className="hidden" />
      <div className="flex gap-3">
        <button onClick={capture} disabled={!ready} className="btn-primary flex-1 text-lg disabled:cursor-not-allowed" style={{ padding: '16px' }}>Capture</button>
        <button onClick={() => { streamRef.current?.getTracks().forEach(t => t.stop()); onClose() }} className="btn-secondary" style={{ padding: '16px 24px' }}>Cancel</button>
      </div>
    </div>
  )
}

function CropSelector({ imageDataUrl, onCrop, onSkip, onCancel }) {
  const containerRef = useRef()
  const imgRef = useRef()
  const [dragging, setDragging] = useState(false)
  const [start, setStart] = useState(null)
  const [end, setEnd] = useState(null)

  function getPos(e) {
    const rect = containerRef.current.getBoundingClientRect()
    const clientX = e.touches ? e.touches[0].clientX : e.clientX
    const clientY = e.touches ? e.touches[0].clientY : e.clientY
    return {
      x: Math.max(0, Math.min(clientX - rect.left, rect.width)),
      y: Math.max(0, Math.min(clientY - rect.top, rect.height)),
    }
  }

  function handleStart(e) {
    e.preventDefault()
    setDragging(true)
    const p = getPos(e)
    setStart(p)
    setEnd(p)
  }

  function handleMove(e) {
    if (!dragging) return
    e.preventDefault()
    setEnd(getPos(e))
  }

  function handleEnd() {
    setDragging(false)
  }

  function getRect() {
    if (!start || !end) return null
    const x = Math.min(start.x, end.x)
    const y = Math.min(start.y, end.y)
    const w = Math.abs(end.x - start.x)
    const h = Math.abs(end.y - start.y)
    if (w < 10 || h < 10) return null
    return { x, y, w, h }
  }

  function handleCrop() {
    const rect = getRect()
    if (!rect) return
    const img = imgRef.current
    const container = containerRef.current
    if (!img || !container) return

    const scaleX = img.naturalWidth / container.offsetWidth
    const scaleY = img.naturalHeight / container.offsetHeight

    const canvas = document.createElement('canvas')
    const sx = rect.x * scaleX
    const sy = rect.y * scaleY
    const sw = rect.w * scaleX
    const sh = rect.h * scaleY
    canvas.width = sw
    canvas.height = sh
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh)
    onCrop(canvas.toDataURL('image/jpeg', 0.95))
  }

  const rect = getRect()

  return (
    <div className="space-y-3">
      <div className="text-sm text-[var(--color-accent)] font-medium">Drag to select the date code region</div>
      <div
        ref={containerRef}
        className="relative rounded-lg overflow-hidden cursor-crosshair select-none touch-none"
        style={{ background: '#000', border: '1px solid var(--color-border)' }}
        onMouseDown={handleStart}
        onMouseMove={handleMove}
        onMouseUp={handleEnd}
        onMouseLeave={handleEnd}
        onTouchStart={handleStart}
        onTouchMove={handleMove}
        onTouchEnd={handleEnd}
      >
        <img
          ref={imgRef}
          src={imageDataUrl}
          alt="Select date code region"
          className="block w-full max-h-[50vh] object-contain"
          draggable={false}
        />
        {rect && (
          <>
            <div className="absolute inset-0 bg-black/50" style={{
              clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${rect.x}px ${rect.y}px, ${rect.x}px ${rect.y + rect.h}px, ${rect.x + rect.w}px ${rect.y + rect.h}px, ${rect.x + rect.w}px ${rect.y}px, ${rect.x}px ${rect.y}px)`
            }} />
            <div className="absolute border-2 rounded" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, borderColor: 'var(--color-accent)' }} />
          </>
        )}
      </div>
      <div className="flex gap-3">
        <button onClick={handleCrop} disabled={!rect} className="btn-primary flex-1 disabled:cursor-not-allowed" style={{ padding: '12px' }}>Scan Selected Area</button>
        <button onClick={onSkip} className="btn-secondary text-sm" style={{ padding: '12px 16px' }}>Scan Full Image</button>
        <button onClick={onCancel} className="btn-secondary text-sm" style={{ padding: '12px 16px' }}>Cancel</button>
      </div>
    </div>
  )
}

export default function DateCodeScanner() {
  const [rawImageDataUrl, setRawImageDataUrl] = useState(null)
  const [croppedDataUrl, setCroppedDataUrl] = useState(null)
  const [ocrResult, setOcrResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [history, setHistory] = useState(getDateCodes)
  const [operator, setOperator] = useState('')
  const [batchNote, setBatchNote] = useState('')
  const [verified, setVerified] = useState(null)
  const [showCamera, setShowCamera] = useState(false)
  const [phase, setPhase] = useState('capture')
  const fileRef = useRef()
  const nativeCameraRef = useRef()

  const runOCR = useCallback(async (dataUrl) => {
    setCroppedDataUrl(dataUrl)
    setLoading(true)
    setOcrResult(null)
    setVerified(null)
    setPhase('result')
    try {
      const worker = await createWorker('eng', 1, { logger: () => {} })
      const { data } = await worker.recognize(dataUrl)
      const text = data?.text?.trim()
      setOcrResult(text || '(no text detected)')
      await worker.terminate()
    } catch (err) {
      const msg = err?.message || err?.toString?.() || 'Unknown error'
      setOcrResult(`OCR Error: ${msg}`)
    }
    setLoading(false)
  }, [])

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(new Error('Failed to read file'))
      reader.readAsDataURL(blob)
    })
  }

  function isHeic(file) {
    if (file.type && (file.type.includes('heic') || file.type.includes('heif'))) return true
    return /\.(heic|heif)$/i.test(file.name || '')
  }

  async function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setLoading(true)
    setPhase('capture')
    try {
      let processable = file
      if (isHeic(file)) {
        const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 })
        processable = Array.isArray(converted) ? converted[0] : converted
      }
      const dataUrl = await blobToDataUrl(processable)
      setRawImageDataUrl(dataUrl)
      setPhase('crop')
      setLoading(false)
    } catch (err) {
      setLoading(false)
      setOcrResult(`Error processing image: ${err?.message || err}`)
      setPhase('result')
    }
    e.target.value = ''
  }

  function handleCameraCapture(dataUrl) {
    setShowCamera(false)
    setRawImageDataUrl(dataUrl)
    setPhase('crop')
  }

  function handleCrop(croppedUrl) {
    runOCR(croppedUrl)
  }

  function handleSkipCrop() {
    runOCR(rawImageDataUrl)
  }

  function handleSave() {
    addDateCode({
      ocrText: ocrResult,
      verified: verified === true,
      operator,
      batchNote,
      imageData: croppedDataUrl || rawImageDataUrl,
    })
    setHistory(getDateCodes())
    reset()
  }

  function reset() {
    setRawImageDataUrl(null)
    setCroppedDataUrl(null)
    setOcrResult(null)
    setVerified(null)
    setOperator('')
    setBatchNote('')
    setShowCamera(false)
    setPhase('capture')
    setLoading(false)
  }

  const hasCamera = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

  return (
    <div className="space-y-6">
      <div>
        <div className="section-header" style={{ paddingBottom: '8px', marginBottom: '4px', borderBottom: 'none' }}>Date Code Scanner</div>
        <p className="text-xs text-[var(--color-text-muted)]">Photograph a date code, crop to the text, and OCR reads it automatically.</p>
      </div>

      {showCamera && phase === 'capture' && (
        <LiveCamera onCapture={handleCameraCapture} onClose={() => setShowCamera(false)} />
      )}

      {loading && phase === 'capture' && (
        <div className="flex items-center justify-center gap-3 py-12 text-[var(--color-accent)]">
          <div className="w-5 h-5 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin" />
          <span className="text-sm">Converting image...</span>
        </div>
      )}

      {!showCamera && !loading && phase === 'capture' && (
        <div className="space-y-3">
          {hasCamera && (
            <button
              onClick={() => setShowCamera(true)}
              className="w-full py-8 rounded-lg cursor-pointer transition-all text-center text-[var(--color-accent)] hover:border-[var(--color-accent)]"
              style={{ border: '2px dashed color-mix(in srgb, var(--color-accent) 40%, var(--color-border))', background: 'transparent' }}
            >
              <div className="text-sm font-medium">Open Camera</div>
              <div className="text-xs text-[var(--color-text-muted)] mt-1">Live viewfinder — tap to capture</div>
            </button>
          )}
          <button onClick={() => nativeCameraRef.current?.click()}
            className="w-full py-4 rounded-lg cursor-pointer transition-all text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-accent)]"
            style={{ border: '2px dashed var(--color-border)', background: 'transparent' }}>
            <div className="text-sm">{hasCamera ? 'Or use native camera app' : 'Take Photo (native camera)'}</div>
          </button>
          <input ref={nativeCameraRef} type="file" accept="image/*,.heic,.heif" capture="environment" onChange={handleFile} className="hidden" />
          <button onClick={() => fileRef.current?.click()}
            className="w-full py-4 rounded-lg cursor-pointer transition-all text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-accent)]"
            style={{ border: '2px dashed var(--color-border)', background: 'transparent' }}>
            <div className="text-sm">Upload an image file</div>
          </button>
          <input ref={fileRef} type="file" accept="image/*,.heic,.heif" onChange={handleFile} className="hidden" />
        </div>
      )}

      {phase === 'crop' && rawImageDataUrl && (
        <CropSelector
          imageDataUrl={rawImageDataUrl}
          onCrop={handleCrop}
          onSkip={handleSkipCrop}
          onCancel={reset}
        />
      )}

      {phase === 'result' && (
        <div className="space-y-4">
          <div className="rounded-lg overflow-hidden" style={{ background: '#000', border: '1px solid var(--color-border)' }}>
            <img
              src={croppedDataUrl || rawImageDataUrl}
              alt="Date code"
              className="block w-full max-h-72 object-contain"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-3 py-6 text-[var(--color-accent)]">
              <div className="w-5 h-5 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin" />
              <span className="text-sm">Reading date code...</span>
            </div>
          ) : ocrResult && (
            <>
              <div className="rounded-lg p-4" style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border-subtle)' }}>
                <div className="text-[11px] text-[var(--color-text-muted)] uppercase tracking-wider font-semibold mb-2">OCR Result</div>
                <div className="font-mono text-lg text-[var(--color-accent)] rounded-lg px-4 py-3 break-all whitespace-pre-wrap" style={{ background: 'var(--color-panel)' }}>
                  {ocrResult}
                </div>
              </div>

              <div className="flex gap-3">
                <button onClick={() => setVerified(true)}
                  className="flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all cursor-pointer"
                  style={{
                    background: verified === true ? 'var(--color-status-pass)' : 'var(--color-surface-raised)',
                    color: verified === true ? 'white' : 'var(--color-text-muted)',
                    border: `1px solid ${verified === true ? 'var(--color-status-pass)' : 'var(--color-border)'}`,
                  }}>Correct</button>
                <button onClick={() => setVerified(false)}
                  className="flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all cursor-pointer"
                  style={{
                    background: verified === false ? 'var(--color-status-fail)' : 'var(--color-surface-raised)',
                    color: verified === false ? 'white' : 'var(--color-text-muted)',
                    border: `1px solid ${verified === false ? 'var(--color-status-fail)' : 'var(--color-border)'}`,
                  }}>Incorrect</button>
              </div>

              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Operator</label>
                  <input type="text" value={operator} onChange={e => setOperator(e.target.value)} placeholder="Your name"
                    className="field-input w-full" />
                </div>
                <div>
                  <label className="field-label">Batch / Note</label>
                  <input type="text" value={batchNote} onChange={e => setBatchNote(e.target.value)} placeholder="Optional batch or note"
                    className="field-input w-full" />
                </div>
              </div>

              <div className="flex gap-3">
                <button onClick={handleSave} disabled={verified === null}
                  className="btn-primary flex-1 disabled:cursor-not-allowed" style={{ padding: '12px' }}>
                  Save Date Code Record
                </button>
                <button onClick={reset} className="btn-secondary" style={{ padding: '12px 24px' }}>Retake</button>
              </div>
            </>
          )}
        </div>
      )}

      {history.length > 0 && !showCamera && phase !== 'crop' && (
        <div>
          <div className="section-header">Scan History</div>
          <div className="space-y-2">
            {history.slice(0, 20).map(dc => (
              <div key={dc.id} className="flex items-center gap-3 rounded-lg px-4 py-3"
                style={{
                  background: dc.verified ? 'var(--color-surface)' : 'color-mix(in srgb, var(--color-status-fail) 4%, var(--color-surface))',
                  border: `1px solid ${dc.verified ? 'var(--color-border-subtle)' : 'color-mix(in srgb, var(--color-status-fail) 20%, var(--color-border))'}`,
                }}>
                {dc.imageData && (
                  <img src={dc.imageData} alt="" className="w-12 h-12 object-cover rounded-lg shrink-0" style={{ background: '#000' }} />
                )}
                <div className="flex-1 min-w-0">
                  <div className="font-mono text-sm text-[var(--color-text-primary)] truncate">{dc.ocrText}</div>
                  <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
                    {format(new Date(dc.timestamp), 'MMM d, h:mm a')}
                    {dc.operator && ` · ${dc.operator}`}
                    {dc.batchNote && ` · ${dc.batchNote}`}
                  </div>
                </div>
                <span className="text-xs px-2 py-0.5 rounded-full font-semibold border"
                  style={{
                    color: dc.verified ? 'var(--color-status-pass)' : 'var(--color-status-fail)',
                    background: dc.verified ? 'color-mix(in srgb, var(--color-status-pass) 10%, transparent)' : 'color-mix(in srgb, var(--color-status-fail) 10%, transparent)',
                    borderColor: dc.verified ? 'color-mix(in srgb, var(--color-status-pass) 30%, transparent)' : 'color-mix(in srgb, var(--color-status-fail) 30%, transparent)',
                  }}>
                  {dc.verified ? 'OK' : 'BAD'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
