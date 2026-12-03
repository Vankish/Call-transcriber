import { useEffect, useState } from 'react'

// Un solo par de oyentes para toda la lista, no uno por llamada.
export function useCloudCalls() {
  const [status, setStatus] = useState<CloudStatus | null>(null)
  const [upload, setUpload] = useState<CloudUploadStatus | null>(null)
  useEffect(() => {
    const desk = window.desktopApp
    if (!desk?.cloudStatus) return
    let alive = true
    void desk.cloudStatus().then(s => { if (alive) setStatus(s) }).catch(() => {})
    void desk.cloudUploadStatus?.().then(s => { if (alive) setUpload(s) }).catch(() => {})
    const offStatus = desk.onCloudStatus?.(setStatus)
    const offUpload = desk.onCloudUploadProgress?.(setUpload)
    return () => { alive = false; offStatus?.(); offUpload?.() }
  }, [])
  return { status, upload }
}
