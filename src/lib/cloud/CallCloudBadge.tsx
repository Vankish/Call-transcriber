import { useState } from 'react'
import { CloudIcon, CloudUploadIcon, WarnTriangle } from '../../icons'
import { t } from '../../i18n'
import type { useCloudCalls } from './useCloudCalls'

/** Dónde vive esta llamada, con el botón para subirla o sacarla de la nube. */
export function CallCloudBadge({ id, createdAt, inProgress, cloud, onError, onInfo, onNeedsAccount }: {
  id: string
  createdAt: string
  inProgress: boolean
  cloud: ReturnType<typeof useCloudCalls>
  onError: (message: string) => void
  onInfo: (message: string, sub: string) => void
  onNeedsAccount: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [sharing, setSharing] = useState(false)
  const { status, upload } = cloud
  const calls = status?.calls
  if (!status?.configured || !calls || inProgress) return null
  const signedIn = status.session?.state === 'signed-in'

  const isUp = calls.up.includes(id)
  const wanted = calls.calls[id] ?? (isUp || Date.parse(createdAt) >= calls.since)
  const files = upload?.byCall[id]

  const set = async (value: boolean) => {
    setConfirming(false)
    const r = await window.desktopApp?.cloudSetCalls?.({ ids: [id], wanted: value }).catch(() => null)
    if (!r?.ok) onError(t('No se pudo guardar la elección. Prueba otra vez.'))
  }

  const share = async () => {
    if (!signedIn) { onNeedsAccount(); return }
    setSharing(true)
    const r = await window.desktopApp?.cloudShare?.({ id }).catch(() => null)
    setSharing(false)
    if (r?.ok) onInfo(t('Enlace copiado'), files || !isUp ? t('Pégalo donde quieras. La grabación se verá en cuanto termine de subir. Caduca a los 7 días.') : t('Pégalo donde quieras: quien lo abra ve esta llamada sin cuenta. Caduca a los 7 días.'))
    else onError(t('No se pudo crear el enlace. Revisa internet y prueba otra vez.'))
  }
  const shareBtn = (
    <button type="button" className="audio-cloud audio-cloud--share" disabled={sharing} title={t('Copia un enlace para ver esta llamada sin cuenta: grabación, transcripción y resumen. Si todavía no está en la nube, la sube.')} onClick={e => { e.stopPropagation(); void share() }}>
      {sharing ? t('Creando enlace…') : t('Compartir enlace')}
    </button>
  )

  if (!signedIn) return shareBtn
  if (!wanted) {
    if (isUp) return <span className="audio-cloud audio-cloud--busy">{t('Quitando de la nube…')}</span>
    return (
      <span className="audio-cloud-group" onClick={e => e.stopPropagation()}>
      {shareBtn}
      <button type="button" className="audio-cloud audio-cloud--local" title={t('Sube la grabación, la transcripción, el resumen y los datos de la persona.')} onClick={e => { e.stopPropagation(); void set(true) }}>
        <CloudUploadIcon size={12} /> {t('Solo en este PC · Subir')}
      </button>
      </span>
    )
  }
  return (
    <span className="audio-cloud-group" onClick={e => e.stopPropagation()}>
      {shareBtn}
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
