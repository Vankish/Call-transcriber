# Puesta en marcha de la nube

Esta guía es para dejar la nube funcionando de verdad, con cuentas tuyas. Está pensada para
hacerla sin saber programar: cada paso dice dónde pulsar y qué copiar. Calcula una tarde.

Vas a crear tres cosas y a conectarlas entre sí:

1. **Convex**: la base de datos, las cuentas y el audio y vídeo (en Europa).
2. **Google**: para que la gente pueda entrar con su cuenta de Google.
3. **La web** para coaches y clientes, publicada también en Convex.

Al final compilas la app de escritorio apuntando a tu Convex.

> **Regla de oro.** Las claves y contraseñas que vas a ir sacando (de Google y de
> Convex Auth) **solo se pegan en los paneles de Convex**. Nunca en un archivo
> del proyecto, ni en un correo, ni en un chat. Si alguna se escapa, se borra y se crea otra.

Ten a mano un documento privado (fuera del proyecto) donde ir apuntando lo que **no** es
secreto: direcciones y nombres. Te harán falta varias veces:

- La dirección de tu Convex (acaba en `.convex.cloud`)
- La dirección "site" de tu Convex (acaba en `.convex.site`)
  Es también la dirección de tu web.

---

## Antes de empezar

Necesitas, en el PC donde está el proyecto:

- **Node.js** instalado (si `npm run build` ya te funciona, lo tienes).
- Una terminal abierta **en la carpeta del proyecto** (en VS Code: Terminal → New Terminal).
- Haber ejecutado una vez `npm ci` para tener las dependencias.

---

## 1. Convex (base de datos y cuentas)

### 1.1 Crear la cuenta y el proyecto

1. Entra en <https://dashboard.convex.dev> y crea una cuenta (con GitHub o con correo).
2. Pulsa **Create Project**. Nombre: por ejemplo `call-transcriber`.
3. La **región** no se elige al crear el proyecto: antes, en **Team Settings → General**, pon
   Europa (Ireland, aws-eu-west-1) por defecto. La de un despliegue ya creado no se cambia.
4. Cuando lo tengas creado, en el proyecto ve a **Production** (arriba, al lado de
   "Development"). Todo lo que sigue es sobre el despliegue de **producción**.

### 1.2 Subir el código del servidor

En la terminal, dentro de la carpeta del proyecto:

```
npx convex login
```

Se abre el navegador: acepta. Después:

```
npx convex deploy
```

La primera vez te pregunta a qué proyecto subirlo: elige el que acabas de crear. Al
terminar dice algo como `Deployed Convex functions to https://algo-algo-123.eu-west-1.convex.cloud`.

**Apunta esa dirección** (`.convex.cloud`): es tu `VITE_CONVEX_URL`. En el panel de Convex,
en **Settings → URL & Deploy Key**, verás también la dirección que acaba en `.convex.site`:
**apúntala** también, la necesitas para Google.

> Si alguna vez cambia el código de `convex/`, se repite `npx convex deploy`.

### 1.3 Las claves de las sesiones

Convex Auth firma las sesiones con un par de claves propio. En la terminal:

```
node scripts/generar-claves-auth.mjs
```

Te enseña dos valores larguísimos, `JWT_PRIVATE_KEY` y `JWKS`. No los guardes en ningún
sitio: los pegas directamente en el paso siguiente.

### 1.4 Las variables de Convex

En el panel de Convex, despliegue **Production → Settings → Environment Variables**, añade
una por una (botón **Add**). El nombre exacto a la izquierda y el valor a la derecha:

| Variable | Qué poner |
|---|---|
| `JWT_PRIVATE_KEY` | El primer valor del paso 1.3, entero. |
| `JWKS` | El segundo valor del paso 1.3, entero. |
| `SITE_URL` | La dirección de tu web, sin barra al final: tu `.convex.site`. Ej.: `https://algo-algo-123.eu-west-1.convex.site`. |
| `WEB_URL` | La misma dirección que `SITE_URL`. Con ella se montan los enlaces para clientes (`…/l/…`). |
| `AUTH_GOOGLE_ID` | Del paso 3. |
| `AUTH_GOOGLE_SECRET` | Del paso 3. |

Puedes ir rellenando según avances: las de Google las tendrás después.

---

## 2. Audio y vídeo

No hay que configurar nada: van en el almacén de Convex, en la misma región. El plan gratis incluye 1 GB de
archivos y 1 GB de descargas al mes; para más, plan Starter (pago por uso) en **Billing**.

---

## 3. Entrar con Google

1. Entra en <https://console.cloud.google.com> con la cuenta de Google de la empresa.
2. Arriba, selector de proyecto → **New Project** → nombre `Call Transcriber` → Create.
3. Menú → **APIs & Services → OAuth consent screen** (en algunas cuentas se llama
   "Google Auth Platform → Branding"):
   - Tipo de usuario: **External**.
   - Nombre de la app: `Call Transcriber`. Correo de soporte: el tuyo.
   - Dominio autorizado: si te lo pide, el de tu dirección `.convex.site`.
   - Guarda. Mientras esté en modo "Testing" solo pueden entrar los correos que añadas como
     "Test users"; cuando quieras abrirlo a todos, pulsa **Publish app**. Para entrar solo
     con nombre y correo, normalmente Google no pide revisión.
4. Menú → **APIs & Services → Credentials** → **Create credentials → OAuth client ID**:
   - Application type: **Web application**. Nombre: `Convex`.
   - **Authorized JavaScript origins**: la dirección de tu web (tu `.convex.site`).
   - **Authorized redirect URIs**: tu dirección `.convex.site` del paso 1.2 seguida de
     `/api/auth/callback/google`. Ejemplo:
     `https://algo-algo-123.eu-west-1.convex.site/api/auth/callback/google`
   - Create.
5. Te enseña **Client ID** y **Client secret**. Pégalos en Convex como `AUTH_GOOGLE_ID` y
   `AUTH_GOOGLE_SECRET` (paso 1.4).

La app de escritorio **no necesita nada más en Google**: abre Google en tu navegador y, al
terminar, Convex la devuelve a `http://localhost:3000/convex-auth`, una dirección que el
servidor ya tiene permitida. Lo único: el **puerto 3000** del PC tiene que estar libre al
entrar con Google desde la app (si tienes otro programa usándolo, ciérralo un momento).

---

## 4. Publicar la web (en Convex)

```
node scripts/publicar-web.mjs algo-algo-123
```

Con el nombre de tu despliegue. Compila la web y la publica en tu dirección `.convex.site`,
que es la que va en `SITE_URL` y `WEB_URL` (paso 1.4). Necesita el `npx convex login` del paso
1.2 y un despliegue en Irlanda: la dirección `eu-west-1` va fija en el script. Cada vez que
cambie la web, se repite. Un dominio propio necesita el plan Professional de Convex y adaptar
la configuración: aquí se da por hecho `.convex.site`.

---

## 5. Compilar la app de escritorio con la nube

Igual que la web, la app necesita saber la dirección de tu Convex al compilarse. Solo la
dirección pública: ninguna clave va dentro del instalador.

PowerShell, en la carpeta del proyecto:

```
$env:VITE_CONVEX_URL="https://algo-algo-123.eu-west-1.convex.cloud"; npm run package:win
```

El instalador sale en `release/`. `npm run build` guarda la dirección en
`dist/cloud-config.json`, que es lo que lee la app instalada: si ese archivo tiene
`127.0.0.1`, has compilado con la dirección de pruebas (suele venir de un `.env.local`):
vuelve a lanzar el comando de arriba entero.

Sin `VITE_CONVEX_URL`, la app se compila como siempre y la pestaña **Configuración → Nube**
no aparece.

---

## 6. Comprobar que todo funciona

Con la app instalada y la web publicada:

1. App → **Configuración → Nube** → crea una cuenta con correo y contraseña (mínimo 8
   caracteres). Debe decir que has entrado.
2. Sincroniza. Abre la web, entra con la misma cuenta: deberías ver tus llamadas.
3. Prueba **Entrar con Google** en la app y en la web.
4. En la web, **Personas**: invita a otro correo tuyo como coach a un proyecto, entra con
   él en una ventana de incógnito y comprueba que solo ve ese proyecto.
5. Sube una grabación con vídeo y ábrela en la web: tiene que reproducirse. Si no,
   mira **Usage** en Convex: puede que se haya llenado el plan.
6. En una llamada, **Compartir con el cliente**: crea un enlace y ábrelo en incógnito.
7. Borra en la app una llamada de prueba (que no sea lo único que tienes) y sincroniza: tiene
   que desaparecer de la web y su enlace dejar de abrir.

> **Cuidado con las invitaciones.** Al crear una cuenta con contraseña no se comprueba que el
> correo sea de quien la crea. Invita solo a personas de confianza y revisa quién hay en
> **Personas**.

## 7. Qué pasa al borrar

Lo que borras en la app deja de verse en la nube en cuanto sincroniza. El borrado definitivo lo
hace Convex solo, la noche en que se cumplen **7 días** (lo ves en el panel, en **Schedules →
Cron Jobs**). Se van textos, comentarios, enlaces, audio y vídeo; queda una fila vacía con
identificadores, fechas y datos técnicos. Del PC, en cambio, los archivos se borran al momento.

Si te equivocas, dentro de esos 7 días se puede recuperar en el panel, en **Data**: quita
`deletedAt` y `purgeAfter` de la fila del proyecto, del perfil y de cada llamada.

Dos cosas que la app no hace sola: si borras lo **último** que quedaba en el PC, la nube no se
toca hasta que crees otra carpeta y se sincronice; y para cerrar una cuenta hay que borrar sus datos a mano desde el panel.
El detalle está en `CONTRATO.md`, apartado **Borrado**.

## 8. Lo que falta rellenar fuera de aquí

- En `legal/`, los textos tienen huecos entre corchetes (empresa, contactos, proveedores de IA,
  plazos de retención…). La región ya está puesta: Convex en **UE, aws-eu-west-1 (Irlanda)**.
- Los textos legales los tiene que revisar alguien con conocimientos de protección de datos
  antes de usarlos con candidatos reales.
