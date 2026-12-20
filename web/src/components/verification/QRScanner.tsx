import { useEffect, useRef, useState } from 'react'
import type { IScannerControls } from '@zxing/browser'
import { NativeSelect } from '@/components/common/NativeSelect'
import { Button } from '@/components/ui/button'
import { isDeliveryCode } from '@/features/verification/labels'

interface QRScannerProps {
  /** Called once, with the first delivery code. The camera is off by then. */
  onCode: (code: string) => void
  onClose: () => void
}

function problem(cause: unknown): string {
  switch (cause instanceof Error ? cause.name : '') {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'The camera is blocked. Allow it for this site in the settings of your browser, then try again.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera was found on this device.'
    case 'NotReadableError':
      return 'Another program is using the camera. Close it, then try again.'
    default:
      return 'The camera could not be started.'
  }
}

/** Reads a delivery code with the camera. Releases it on a result, on closing and when the page is left. */
export function QRScanner({ onCode, onClose }: QRScannerProps) {
  const video = useRef<HTMLVideoElement>(null)
  const report = useRef(onCode)
  report.current = onCode
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])
  const [camera, setCamera] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<'starting' | 'scanning' | 'failed'>('starting')
  const [message, setMessage] = useState('')

  useEffect(() => {
    let stopped = false
    let controls: IScannerControls | undefined
    const fail = (text: string) => {
      setState('failed')
      setMessage(text)
    }
    setState('starting')
    setMessage('')
    // Browsers only offer cameras to pages that were loaded securely.
    if (!navigator.mediaDevices?.getUserMedia) {
      fail('This browser gives no access to a camera here. Cameras need a secure (https) address.')
      return
    }
    const start = async () => {
      try {
        const { BrowserQRCodeReader } = await import('@zxing/browser')
        if (stopped || !video.current) return
        // A single frame is often not readable, so look at several a second. The default is two.
        const started = await new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 120 }).decodeFromConstraints(
          { video: camera ? { deviceId: { exact: camera } } : { facingMode: { ideal: 'environment' } } },
          video.current,
          (result, _error, current) => {
            if (!result || stopped) return
            if (!isDeliveryCode(result.getText())) {
              setMessage('That is not a WarmMesh delivery code. Scan the one in the volunteer app.')
              return
            }
            stopped = true
            current.stop()
            report.current(result.getText())
          },
        )
        controls = started
        if (stopped) {
          started.stop()
          return
        }
        setState('scanning')
        // Their names are only available once access was granted.
        const found = await BrowserQRCodeReader.listVideoInputDevices()
        if (!stopped) setCameras(found)
      } catch (cause) {
        if (!stopped) fail(problem(cause))
      }
    }
    void start()
    return () => {
      stopped = true
      controls?.stop()
    }
  }, [camera, attempt])

  return (
    <div className="grid gap-3">
      <div className="relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-lg bg-slate-900" hidden={state === 'failed'}>
        <video ref={video} muted playsInline className="size-full object-cover" aria-label="Camera preview" />
        {state === 'scanning' && <div className="pointer-events-none absolute inset-[15%] rounded-lg border-2 border-white/80" aria-hidden />}
      </div>
      <p role="status" className="text-center text-muted-foreground">
        {state === 'starting' && 'Starting the camera. Allow access if your browser asks.'}
        {state === 'scanning' && (message || 'Camera is on. Hold the code inside the frame.')}
      </p>
      {state === 'failed' && (
        <p role="alert" className="text-center text-red-800">
          {message} You can also enter the code below.
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {cameras.length > 1 && (
          <NativeSelect aria-label="Camera" className="w-56" value={camera} onChange={(event) => setCamera(event.target.value)}>
            <option value="">Rear camera, if there is one</option>
            {cameras.map(({ deviceId, label }, index) => (
              <option key={deviceId} value={deviceId}>
                {label || `Camera ${index + 1}`}
              </option>
            ))}
          </NativeSelect>
        )}
        {state === 'failed' && <Button onClick={() => setAttempt((count) => count + 1)}>Try again</Button>}
        <Button variant="outline" onClick={onClose}>
          Stop scanner
        </Button>
      </div>
    </div>
  )
}
