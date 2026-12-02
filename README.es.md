# Call Transcriber

[English](README.md) · **Español**

Graba, transcribe y resume entrevistas de trabajo con IA. Aplicación de escritorio para
Windows: captura tu micrófono **y** el audio de la videollamada, separa quién dice qué,
transcribe y genera un resumen de evaluación.

**Los datos se quedan en tu ordenador.** No hay servidor nuestro, no hay cuenta obligatoria
y no hay suscripción. Pones tu propia clave de un servicio de IA (Groq es gratis y no pide
tarjeta) y listo.

> **Solo Windows 10/11.** La captura del audio del sistema usa `loopback`, que en la
> práctica es de Windows. En macOS y Linux compila, pero no graba.

![Resumen de una entrevista generado con IA, ordenado por los criterios del proyecto](docs/capturas/es/resumen.png)

<details>
<summary>Más capturas</summary>

**Inicio:** proyectos activos y actividad reciente.
![Pantalla de inicio](docs/capturas/es/inicio.png)

**Un proyecto:** criterios de evaluación y el estado de cada perfil.
![Detalle de un proyecto](docs/capturas/es/proyecto.png)

**Transcripción:** separada por hablante, con marcas de tiempo y editable.
![Transcripción de una entrevista](docs/capturas/es/transcripcion.png)

</details>

*Todos los nombres y datos de las capturas son inventados.*

---

## Qué hace

- **Graba micrófono + audio del sistema a la vez**, o solo micrófono. Opcionalmente, vídeo
  de la pantalla o de una ventana concreta.
- **Separa hablantes**: usa la pista limpia del interlocutor para saber cuál de las voces
  es la suya, en vez de adivinar por los silencios.
- **Transcribe** con el servicio que elijas y te deja editar el texto a mano.
- **Resume** en dos formatos: ejecutivo (por secciones) o descriptivo (prosa), y con dos
  contextos: entrevista de selección o reunión de negocio. **El resumen sale en el idioma
  de la entrevista**: una llamada en inglés da un informe en inglés, aunque la app esté en
  español.
- **En español y en inglés.** Arranca en el idioma de Windows y se cambia en
  *Configuración → General*.
- **Organiza** por proyectos, candidatos y entrevistas, con criterios de evaluación y
  entrevistadores por proyecto.
- **Consentimiento del candidato** (RGPD): casilla, aviso al grabar, exportación y borrado
  de datos.
- **Exporta a PDF**.

## Instalación

1. Descarga el instalador de la [última versión](https://github.com/Vankish/Call-transcriber/releases/latest)
   (`Call-Transcriber-Setup-X.Y.Z.exe`).
2. Ejecútalo. **Windows te va a avisar de que el editor es desconocido**: pulsa
   `Más información` → `Ejecutar de todas formas`.

   No es un fallo ni una alarma real: ese aviso se quita comprando un certificado de firma
   de código (200-400 €/año) y este proyecto no lo tiene. Por lo mismo, **la app no se
   actualiza sola**: te avisa cuando hay versión nueva y te abre esta misma página para que
   descargues el instalador.

3. Ábrela. Entra directa, sin cuenta ni registro.
4. Te pedirá una **API key de IA**. La de Groq es gratis y no pide tarjeta:
   [console.groq.com](https://console.groq.com) → *API Keys* → crear una → pegarla.

Ya está. La clave se guarda solo en tu equipo y nunca se envía a ningún sitio que no sea
el proveedor de IA que hayas elegido.

## Qué servicio de IA usar

La app no depende de ningún proveedor: sabe hablar los dialectos de API más comunes y
puedes cambiar de servicio en **Configuración → Motores de IA** sin tocar nada más.

| Servicio | Para | Nota |
|---|---|---|
| **Groq** | Transcribir y resumir | Gratis, sin tarjeta. Lo más fácil para empezar. |
| **ElevenLabs (Scribe)** | Transcribir | El mejor en español y separando hablantes. De pago pasada la cuota gratuita. |
| **OpenAI** | Transcribir y resumir | |
| **Deepgram** | Transcribir | |
| **Anthropic (Claude)** | Resumir | |
| **Otro (personalizado)** | Ambos | Escribe tú la URL: tu propio servidor, un modelo local, lo que sea. |

Los que llevan la etiqueta **«sin probar»** en la app tienen el adaptador escrito pero
nadie los ha ejecutado contra la API real todavía.

## Sincronizar entre ordenadores y compartir carpetas *(opcional)*

Sin cuenta, todo vive en este equipo. Si quieres abrir tus entrevistas desde otro
ordenador o dar acceso a un compañero, hace falta una base de datos, y **cada usuario pone
la suya** — así tus datos son tuyos y nadie los aloja por ti. El plan gratuito de Supabase
llega para unas 15 entrevistas con audio.

Esto **no viene en el instalador**: el `.exe` publicado es solo local a propósito. Para
tener la nube hay que compilar tu propia copia:

```bash
git clone https://github.com/Vankish/Call-transcriber.git
cd Call-transcriber
npm install
```

1. Crea un proyecto gratuito en [supabase.com](https://supabase.com).
2. En su **SQL Editor** → *New query*, pega entero
   [`supabase/setup.sql`](supabase/setup.sql) y pulsa **Run**. Crea las tablas, los
   permisos y el almacén de audios de una vez.
3. Copia `.env.example` a `.env` y rellénalo con los datos de
   **Project Settings → API** de tu proyecto:

   ```
   VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co
   VITE_SUPABASE_ANON_KEY=TU_CLAVE_PUBLICABLE
   ```

4. `npm run package:win:personal` genera tu instalador en `release/`. Ojo: `package:win` a
   secas **no sirve** para esto, porque compila con credenciales de relleno a propósito (es
   el que se publica y no debe llevar las de nadie dentro).

Con eso aparece el registro en la pantalla de entrada. Al crear la cuenta, lo que ya
tuvieras en local se sube solo.

**Límites del plan gratuito:** 1 GB de archivos y 50 MB por archivo. Un mp3 de una hora
(~32 MB) entra; uno de dos horas, no. El **vídeo nunca se sube**: pesa unos 300 MB por
entrevista y llenaría el gigabyte con dos.

### Nube con web para coaches y clientes (Convex)

También se puede compilar con una nube aparte, en tu propio proyecto de
[Convex](https://convex.dev): sube una copia de las llamadas, **con audio y vídeo**, y publica
una web donde los coaches que invites las ven y comentan y los clientes abren un enlace que
caduca a los 7 días. Lo que borras en la app deja de verse ahí al sincronizar y se elimina
definitivamente a los 7 días. De momento solo sube: no descarga a un segundo ordenador. Cómo montarla:
[`docs/nube/PUESTA-EN-MARCHA.md`](docs/nube/PUESTA-EN-MARCHA.md).

## Privacidad

Estás grabando a personas en un proceso de selección, así que conviene saber exactamente
por dónde pasan sus datos:

- **La grabación de audio** sale de tu equipo hacia el proveedor de transcripción que
  hayas elegido. Todos los incluidos por defecto tienen los servidores en **Estados
  Unidos**.
- **El texto de la entrevista** sale hacia el proveedor de resumen.
- **El vídeo** no sale de tu ordenador, salvo que compiles con la nube de Convex e inicies
  sesión en ella.
- **Tus claves de IA** se guardan solo en el `config.json` local de la instalación.
- Si activas la sincronización, los datos y los audios que subas van a **tu** proyecto de
  Supabase. Con la nube de Convex, los datos, el audio y el vídeo van a **tu** proyecto de
  Convex.

En [`legal/`](legal/) hay borradores de política de privacidad, consentimiento del
candidato, contrato de encargo (DPA) y política de retención. **Son borradores y necesitan
la revisión de un abogado** antes de usarse de verdad.

## Desarrollo

```bash
npm install
npm run desktop:dev     # app de escritorio con recarga en caliente
npm run build           # tsc + vite → dist/
npm run package:win     # build + instalador NSIS en release/
npm run lint
npm run i18n:check      # que ninguna frase se quede sin traducir al inglés
```

⚠️ `electron-builder` **no compila nada**: empaqueta lo que haya en `dist/`. Si lo lanzas
sin `npm run build` delante, reconstruyes el `.exe` con el código viejo.

**Textos de la interfaz.** Se escriben en español dentro de `t('...')` y la traducción al
inglés va en `src/i18n.ts` (o en `electron/i18n.cjs` con `tr('...')` si el texto sale del
proceso principal). `npm run i18n:check` avisa de las que falten.

Más contexto del proyecto en [`CLAUDE.md`](CLAUDE.md).

## Licencia

[MIT](LICENSE).
