import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as EventoPuntero, type RefObject } from 'react'
import { useDatos } from '../data/contexto'
import type { Archivo, UrlFirmada } from '../data/tipos'
import { t } from '../i18n'
import { tiempo as fmt } from '../formato'
import { mensajeDeError } from '../errores'

export interface Marca { id: string; atSec: number; resuelto: boolean; texto: string }

interface Props {
  archivos: Archivo[]
  duracionSec: number
  shareToken?: string
  mediaRef: RefObject<HTMLMediaElement | null>
  marcas: Marca[]
  onMarca?: (id: string) => void
  onTiempo: (seg: number) => void
}

const VELOCIDADES = [0.75, 1, 1.25, 1.5, 1.75, 2]
// Las URL firmadas duran una hora. Se pide otra cinco minutos antes, y si el
// vídeo está sonando se cambia como muy tarde un minuto antes de que caduque.
const RENOVAR_ANTES = 5 * 60_000
const CAMBIAR_ANTES = 60_000

/** Iconos dibujados: los caracteres (▶ ❚❚ ↺ 🔊) cambian de tamaño y forma según
 * la fuente y el sistema, y los emoji ni siquiera respetan el color blanco. */
const Icono = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)
/* Play y pausa sin cantos: el triángulo lleva un trazo grueso con uniones
   redondas del mismo color, que le redondea las tres puntas, y las barras de la
   pausa son píldoras (radio = medio ancho). */
const Play = ({ tam = 22 }: { tam?: number }) => (
  <svg viewBox="0 0 24 24" width={tam} height={tam} aria-hidden>
    <path d="M9 6.2v11.6c0 .8.86 1.3 1.55.88l9.1-5.8a1.05 1.05 0 0 0 0-1.76l-9.1-5.8C9.86 4.9 9 5.4 9 6.2z" fill="currentColor" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" transform="translate(-1.2 0)" />
  </svg>
)
const Pausa = ({ tam = 22 }: { tam?: number }) => (
  <svg viewBox="0 0 24 24" width={tam} height={tam} aria-hidden fill="currentColor">
    <rect x="5.5" y="4.5" width="4.6" height="15" rx="2.3" />
    <rect x="13.9" y="4.5" width="4.6" height="15" rx="2.3" />
  </svg>
)
const ALTAVOZ = 'M11 5 6 9H3v6h3l5 4V5z'
const PANTALLA = 'M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4'
const SALIR_PANTALLA = 'M9 4v4a1 1 0 0 1-1 1H4M20 9h-4a1 1 0 0 1-1-1V4M15 20v-4a1 1 0 0 1 1-1h4M4 15h4a1 1 0 0 1 1 1v4'

/** Flecha en círculo con el 10 dentro, como en los reproductores de siempre. */
const Saltar = ({ adelante }: { adelante?: boolean }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <g transform={adelante ? 'matrix(-1 0 0 1 24 0)' : undefined}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
      <path d="M6.5 2.8v4h4" />
    </g>
    <text x="12" y="15.6" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="currentColor" stroke="none" fontFamily="system-ui, sans-serif">10</text>
  </svg>
)

const Volumen = ({ nivel }: { nivel: 0 | 1 | 2 }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={ALTAVOZ} fill="currentColor" />
    {nivel === 0 && <path d="m16 9 6 6m0-6-6 6" />}
    {nivel >= 1 && <path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4" />}
    {nivel === 2 && <path d="M18.6 5.6a9 9 0 0 1 0 12.8" />}
  </svg>
)

const listo = (a?: Archivo) => a?.uploadStatus === 'done'

/** Vídeo si está subido; si no, el audio mezclado; si no, el del interlocutor. */
function elegirArchivo(archivos: Archivo[]) {
  const video = archivos.find((a) => a.kind === 'video')
  const elegido = listo(video)
    ? video
    : archivos.find((a) => a.kind === 'mix' && listo(a)) ?? archivos.find((a) => a.kind === 'system' && listo(a))
  return { elegido, videoSubiendo: Boolean(video && !listo(video)) }
}

/**
 * La URL del archivo, renovada sola antes de caducar.
 *
 * Cambiar el `src` de un vídeo lo recarga desde el principio, así que antes de
 * cambiarlo se apunta dónde iba (segundo, velocidad, si sonaba) y se restaura
 * en cuanto el nuevo tiene sus metadatos: para quien mira es un parpadeo, no un
 * corte. Si aun así caduca (el portátil estuvo suspendido una hora, p. ej.), el
 * error del vídeo dispara una renovación con el mismo truco.
 */
function useUrlFirmada(mediaId: string | undefined, shareToken: string | undefined, mediaRef: RefObject<HTMLMediaElement | null>) {
  const pedir = useDatos().usePedirUrl()
  const [firma, setFirma] = useState<(UrlFirmada & { mediaId: string }) | null>(null)
  const [error, setError] = useState<unknown>(null)
  const restaurar = useRef<{ t: number; sonando: boolean; velocidad: number } | null>(null)
  const ultimoReintento = useRef(0)

  const aplicar = useCallback((nueva: UrlFirmada & { mediaId: string }) => {
    const el = mediaRef.current
    if (el && el.currentSrc) restaurar.current = { t: el.currentTime, sonando: !el.paused && !el.ended, velocidad: el.playbackRate }
    setFirma(nueva)
  }, [mediaRef])

  // La primera URL, y otra cada vez que cambia el archivo.
  useEffect(() => {
    if (!mediaId) return
    let vivo = true
    pedir(mediaId, shareToken).then(
      (u) => { if (vivo) { setError(null); setFirma({ ...u, mediaId }) } },
      (e) => { if (vivo) setError(e) },
    )
    return () => { vivo = false }
    // `pedir` cambia de identidad en cada render; lo que importa es el archivo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaId, shareToken])

  // Renovación antes de caducar.
  useEffect(() => {
    if (!firma) return
    let vivo = true
    const timers: number[] = []
    const renovar = () => {
      pedir(firma.mediaId, shareToken).then((u) => {
        if (!vivo) return
        const nueva = { ...u, mediaId: firma.mediaId }
        const el = mediaRef.current
        if (!el || el.paused || el.ended) { aplicar(nueva); return }
        // Sonando: se espera a una pausa, o al último minuto si no la hay.
        const alPausar = () => { if (vivo) aplicar(nueva) }
        el.addEventListener('pause', alPausar, { once: true })
        timers.push(window.setTimeout(() => {
          el.removeEventListener('pause', alPausar)
          if (vivo) aplicar(nueva)
        }, Math.max(0, firma.expiresAt - Date.now() - CAMBIAR_ANTES)))
      }, () => { /* se reintenta con el error del vídeo si de verdad caduca */ })
    }
    timers.push(window.setTimeout(renovar, Math.max(0, firma.expiresAt - Date.now() - RENOVAR_ANTES)))
    return () => { vivo = false; timers.forEach((x) => clearTimeout(x)) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, shareToken, aplicar])

  /** El vídeo no carga: casi siempre es la URL caducada. Se pide otra una vez. */
  const alFallar = useCallback(() => {
    if (!firma) return
    if (Date.now() - ultimoReintento.current < 15_000) {
      setError(new Error('media'))
      return
    }
    ultimoReintento.current = Date.now()
    pedir(firma.mediaId, shareToken).then((u) => aplicar({ ...u, mediaId: firma.mediaId }), setError)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, shareToken, aplicar])

  /** Al tener metadatos el archivo nuevo, se vuelve a donde iba. */
  const alCargar = useCallback(() => {
    const el = mediaRef.current
    const r = restaurar.current
    if (!el || !r) return
    restaurar.current = null
    el.currentTime = r.t
    el.playbackRate = r.velocidad
    if (r.sonando) void el.play().catch(() => {})
  }, [mediaRef])

  return { url: firma && firma.mediaId === mediaId ? firma.url : undefined, error, alFallar, alCargar }
}

export function Reproductor({ archivos, duracionSec, shareToken, mediaRef, marcas, onMarca, onTiempo }: Props) {
  const { elegido, videoSubiendo } = elegirArchivo(archivos)
  const { url, error, alFallar, alCargar } = useUrlFirmada(elegido?._id, shareToken, mediaRef)
  const marco = useRef<HTMLDivElement>(null)
  const [sonando, setSonando] = useState(false)
  const [esperando, setEsperando] = useState(false)
  const [pos, setPos] = useState(0)
  const [dur, setDur] = useState(duracionSec)
  const [velocidad, setVelocidad] = useState(1)
  const [volumen, setVolumen] = useState(1)
  const [silencio, setSilencio] = useState(false)
  // Dónde está el ratón sobre la barra (en segundos) y, mientras se arrastra,
  // el segundo bajo el dedo. Mientras hay arrastre la bola sigue al dedo y no al
  // vídeo: el vídeo va por detrás buscando fotogramas y su tiempo daría saltos.
  const [encima, setEncima] = useState<number | null>(null)
  const [arrastre, setArrastre] = useState<number | null>(null)
  const arrastrando = arrastre !== null
  // Saltos pendientes: si el vídeo aún está buscando el anterior, solo se guarda
  // el último destino y se pide al terminar. Pedir un salto en cada movimiento
  // del ratón encola decenas de búsquedas y el vídeo se queda congelado.
  const destino = useRef<number | null>(null)

  // Se escucha al navegador y no se guarda al pulsar: con Esc también se sale.
  const [completa, setCompleta] = useState(false)
  useEffect(() => {
    const cambio = () => setCompleta(document.fullscreenElement === marco.current && marco.current !== null)
    document.addEventListener('fullscreenchange', cambio)
    return () => document.removeEventListener('fullscreenchange', cambio)
  }, [])

  const esVideo = elegido?.kind === 'video'
  const total = dur || duracionSec || 1

  const alternar = () => {
    const el = mediaRef.current
    if (!el) return
    if (el.paused) void el.play().catch(() => {})
    else el.pause()
  }
  const ir = (s: number) => {
    const el = mediaRef.current
    if (!el) return
    destino.current = null
    el.currentTime = Math.min(Math.max(0, s), total)
    setPos(el.currentTime)
    onTiempo(el.currentTime)
  }
  /** Salto durante el arrastre: uno cada vez, siempre al último sitio pedido. */
  const buscar = (s: number) => {
    const el = mediaRef.current
    if (!el) return
    if (el.seeking) { destino.current = s; return }
    destino.current = null
    el.currentTime = s
  }
  const alBuscado = () => {
    const el = mediaRef.current
    const s = destino.current
    if (!el || s === null) return
    destino.current = null
    el.currentTime = s
  }
  const alternarPantalla = () => {
    if (document.fullscreenElement) { void document.exitFullscreen().catch(() => {}); return }
    const caja = marco.current
    if (caja?.requestFullscreen) { void caja.requestFullscreen().catch(() => {}); return }
    // El iPhone no deja poner en grande un div, solo el vídeo con sus controles.
    const v = mediaRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    v?.webkitEnterFullscreen?.()
  }
  const cambiarVelocidad = (v: number) => {
    setVelocidad(v)
    if (mediaRef.current) mediaRef.current.playbackRate = v
  }
  const cambiarVolumen = (v: number) => {
    const nuevo = Math.min(1, Math.max(0, v))
    setVolumen(nuevo)
    setSilencio(nuevo === 0)
    const el = mediaRef.current
    if (el) { el.volume = nuevo; el.muted = nuevo === 0 }
  }
  const alternarSilencio = () => {
    const el = mediaRef.current
    // Quitar el silencio con el volumen a cero no se oiría: vuelve a la mitad.
    if (silencio && volumen === 0) { cambiarVolumen(0.5); return }
    setSilencio(!silencio)
    if (el) el.muted = !silencio
  }
  const teclas = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); alternar() }
    if (e.key === 'ArrowLeft') { e.preventDefault(); ir(pos - 5) }
    if (e.key === 'ArrowRight') { e.preventDefault(); ir(pos + 5) }
    if (e.key === 'ArrowUp') { e.preventDefault(); cambiarVolumen(volumen + 0.1) }
    if (e.key === 'ArrowDown') { e.preventDefault(); cambiarVolumen(volumen - 0.1) }
    if (e.key === 'm') { e.preventDefault(); alternarSilencio() }
    if (e.key === 'f' && esVideo) { e.preventDefault(); alternarPantalla() }
  }

  if (!elegido) {
    return (
      <div className="reproductor reproductor--vacio">
        <div className="reproductor__aviso">
          <strong>{videoSubiendo ? t('El vídeo todavía se está subiendo') : t('Esta llamada no tiene grabación en la nube')}</strong>
          <span>{videoSubiendo ? t('Se sube desde el ordenador de quien grabó. Vuelve en un rato.') : t('Puedes leer la transcripción y el resumen.')}</span>
        </div>
      </div>
    )
  }

  const eventos = {
    src: url,
    preload: 'metadata' as const,
    onPlay: () => setSonando(true),
    onPause: () => setSonando(false),
    onEnded: () => setSonando(false),
    onWaiting: () => setEsperando(true),
    onPlaying: () => setEsperando(false),
    onCanPlay: () => setEsperando(false),
    onTimeUpdate: (e: { currentTarget: HTMLMediaElement }) => { setPos(e.currentTarget.currentTime); onTiempo(e.currentTarget.currentTime) },
    onSeeked: alBuscado,
    onLoadedMetadata: (e: { currentTarget: HTMLMediaElement }) => {
      if (Number.isFinite(e.currentTarget.duration)) setDur(e.currentTarget.duration)
      e.currentTarget.playbackRate = velocidad
      e.currentTarget.volume = volumen
      e.currentTarget.muted = silencio
      alCargar()
    },
    onError: alFallar,
  }

  const pct = (s: number) => `${Math.min(100, (s / total) * 100)}%`
  const segundosEn = (e: { clientX: number; currentTarget: HTMLElement }) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * total
  }
  /* El arrastre se calcula aquí y no con el <input type=range>: el rango nativo
     resta el ancho de su tirador, así que su segundo no coincidía con el que
     marcaba la etiqueta (varios segundos de diferencia en vídeos largos). */
  const empezarArrastre = (e: EventoPuntero<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.barra__marca')) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const s = segundosEn(e)
    setArrastre(s)
    buscar(s)
  }
  const moverPuntero = (e: EventoPuntero<HTMLDivElement>) => {
    const s = segundosEn(e)
    setEncima(s)
    if (arrastrando) { setArrastre(s); buscar(s) }
  }
  const soltar = (e: EventoPuntero<HTMLDivElement>) => {
    if (!arrastrando) return
    const s = segundosEn(e)
    setArrastre(null)
    ir(s)
  }
  const visto = arrastre ?? pos
  // Al arrastrar, la etiqueta sigue a la bola; si no, al ratón.
  const etiqueta = arrastre ?? encima
  const nivelVolumen: 0 | 1 | 2 = silencio || volumen === 0 ? 0 : volumen < 0.5 ? 1 : 2

  return (
    <div className="reproductor" ref={marco} tabIndex={0} onKeyDown={teclas} aria-label={t('Reproductor')}>
      <div className={esVideo ? 'reproductor__pantalla' : 'reproductor__pantalla reproductor__pantalla--audio'}>
        {esVideo
          ? <video ref={mediaRef as RefObject<HTMLVideoElement | null>} playsInline onClick={alternar} {...eventos} />
          : (
            <>
              <audio ref={mediaRef as RefObject<HTMLAudioElement | null>} {...eventos} />
              <div className="reproductor__onda" aria-hidden>
                {Array.from({ length: 28 }, (_, i) => <span key={i} style={{ height: `${20 + ((i * 37) % 60)}%` }} className={sonando ? 'sonando' : ''} />)}
              </div>
              <span className="reproductor__solo-audio">{videoSubiendo ? t('Solo audio por ahora: el vídeo se está subiendo') : t('Solo audio')}</span>
            </>
          )}
        {(!url || esperando) && !error && <span className="reproductor__rueda" aria-label={t('Cargando…')} />}
        {error ? (
          <div className="reproductor__error" role="alert">
            <strong>{t('No se puede reproducir')}</strong>
            <span>{mensajeDeError(error)}</span>
          </div>
        ) : null}
        {!sonando && url && !error && esVideo && (
          <button className="reproductor__grande" onClick={alternar} aria-label={t('Reproducir')}><Play tam={30} /></button>
        )}
      </div>

      <div className="controles">
        <div
          className={arrastrando ? 'barra barra--activa' : 'barra'}
          onPointerDown={empezarArrastre}
          onPointerMove={moverPuntero}
          onPointerUp={soltar}
          onPointerCancel={() => setArrastre(null)}
          onPointerLeave={() => setEncima(null)}
        >
          <div className="barra__marcas">
            {marcas.map((m) => (
              <button
                key={m.id}
                className={m.resuelto ? 'barra__marca barra__marca--resuelta' : 'barra__marca'}
                style={{ left: pct(m.atSec) }}
                title={`${fmt(m.atSec)} · ${m.texto}`}
                aria-label={t('Comentario en {t}', { t: fmt(m.atSec) })}
                onClick={() => { ir(m.atSec); onMarca?.(m.id) }}
              />
            ))}
          </div>
          <div className="barra__pista">
            {encima !== null && <div className="barra__encima" style={{ width: pct(encima) }} />}
            <div className="barra__hecho" style={{ width: pct(visto) }} />
          </div>
          <span className="barra__bola" style={{ left: pct(visto) }} aria-hidden />
          {etiqueta !== null && (
            <span className="barra__etiqueta" style={{ left: `clamp(24px, ${pct(etiqueta)}, calc(100% - 24px))` }} aria-hidden>{fmt(etiqueta)}</span>
          )}
          <input
            className="barra__rango"
            type="range"
            min={0}
            max={total}
            step={0.1}
            value={visto}
            aria-label={t('Posición')}
            onChange={(e) => ir(Number(e.target.value))}
          />
        </div>
        <div className="controles__fila">
          <button className="control" onClick={alternar} aria-label={sonando ? t('Pausa') : t('Reproducir')}>
            {sonando ? <Pausa /> : <Play />}
          </button>
          <button className="control" onClick={() => ir(pos - 10)} aria-label={t('Atrás 10 segundos')} title={t('Atrás 10 segundos')}><Saltar /></button>
          <button className="control" onClick={() => ir(pos + 10)} aria-label={t('Adelante 10 segundos')} title={t('Adelante 10 segundos')}><Saltar adelante /></button>
          <span className="controles__tiempo">{fmt(pos)} <span>/ {fmt(total)}</span></span>
          <span className="controles__hueco" />
          <button className="control" onClick={alternarSilencio} aria-label={silencio ? t('Activar sonido') : t('Silenciar')} title={silencio ? t('Activar sonido') : t('Silenciar')}>
            <Volumen nivel={nivelVolumen} />
          </button>
          <input
            className="control-volumen"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={silencio ? 0 : volumen}
            aria-label={t('Volumen')}
            style={{ ['--lleno' as string]: `${(silencio ? 0 : volumen) * 100}%` }}
            onChange={(e) => cambiarVolumen(Number(e.target.value))}
          />
          <select className="control control--velocidad" value={velocidad} onChange={(e) => cambiarVelocidad(Number(e.target.value))} aria-label={t('Velocidad')} title={t('Velocidad')}>
            {VELOCIDADES.map((v) => <option key={v} value={v}>{v.toLocaleString(undefined, { minimumFractionDigits: v % 1 ? 2 : 0 })}×</option>)}
          </select>
          {esVideo && (
            <button className="control" onClick={alternarPantalla} aria-label={completa ? t('Salir de pantalla completa') : t('Pantalla completa')} title={completa ? t('Salir de pantalla completa') : t('Pantalla completa')}><Icono d={completa ? SALIR_PANTALLA : PANTALLA} /></button>
          )}
        </div>
      </div>
    </div>
  )
}
