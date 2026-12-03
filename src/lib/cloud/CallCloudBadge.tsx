import { useState } from 'react'
import { CloudIcon, CloudUploadIcon, WarnTriangle } from '../../icons'
import { t } from '../../i18n'
import type { useCloudCalls } from './useCloudCalls'

/** Dónde vive esta llamada, con el botón para subirla o sacarla de la nube. */
export function CallCloudBadge({ id, createdAt, inProgress, cloud, onError }: {
  id: string
  createdAt: string
  inProgress: boolean
  cloud: ReturnType<typeof useCloudCalls>
  onError: (message: string) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const { status, upload } = cloud
  const calls = status?.calls
  if (!status?.configured || status.session?.state !== 'signed-in' || !calls || inProgress) return null

  const isUp = calls.up.includes(id)
  const wanted = calls.calls[id] ?? (isUp || Date.parse(createdAt) >= calls.since)
  const files = upload?.byCall[id]

  const set = async (value: boolean) => {
    setConfirming(false)
    const r = await window.desktopApp?.cloudSetCalls?.({ ids: [id], wanted: value }).catch(() => null)
    if (!r?.ok) onError(t('No se pudo guardar la elección. Prueba otra vez.'))
  }

  if (!wanted) {
    if (isUp) return <span className="audio-cloud audio-cloud--busy">{t('Quitando de la nube…')}</span>
    return (
      <button type="button" className="audio-cloud audio-cloud--local" title={t('Sube la grabación, la transcripción, el resumen y los datos de la persona.')} onClick={e => { e.stopPropagation(); void set(true) }}>
        <CloudUploadIcon size={12} /> {t('Solo en este PC · Subir')}
      </button>
    )
  }
  return (
    <span className="audio-cloud-group" onClick={e => e.stopPropagation()}>
      {isUp && files === 'error' ? (
        <button type="button" className="audio-cloud audio-cloud--local audio-cloud--error" onClick={() => void window.desktopApp?.cloudUploadRetry?.()}>
          <WarnTriangle /> {t('No se pudo subir · Reintentar')}
        </button>
      ) : isUp && !files ? (
        <span className="audio-cloud audio-cloud--ok"><CloudIcon size={12} /> {t('En la nube')}</span>
      ) : (
        <span className="audio-cloud audio-cloud--busy"><CloudUploadIcon size={12} /> {t('Subiendo a la nube…')}</span>
      )}
      <button
        type="button"
        className={`audio-cloud audio-cloud--local${confirming ? ' audio-cloud--error' : ''}`}
        title={t('Se queda en este PC. En la web deja de verse al momento, sus enlaces dejan de funcionar y a los 7 días se borra de la nube.')}
        onBlur={() => setConfirming(false)}
        onClick={() => { if (confirming) void set(false); else setConfirming(true) }}
      >
        {confirming ? t('¿Confirmar?') : t('Quitar de la nube')}
      </button>
    </span>
  )
}
