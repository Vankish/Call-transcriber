# Política de Privacidad — Call Transcriber

> **BORRADOR — requiere revisión por un abogado antes de su uso en producción.**

---

## 1. Responsable del tratamiento

El responsable del tratamiento de los datos personales recabados a través de la aplicación **Call Transcriber** es la empresa o profesional que utiliza la aplicación para grabar y evaluar entrevistas de trabajo (en adelante, el "Responsable").

- **Razón social:** [NOMBRE DE LA EMPRESA / RECLUTADOR]
- **NIF/CIF:** [NIF/CIF]
- **Domicilio:** [DIRECCIÓN POSTAL COMPLETA]
- **Correo electrónico de contacto:** [EMAIL DE CONTACTO]
- **Teléfono:** [TELÉFONO]
- **Delegado de Protección de Datos (DPO), si procede:** [NOMBRE / EMAIL DEL DPO]

> Nota: El desarrollador de la aplicación Call Transcriber actúa como proveedor del software y, en su caso, como encargado o subencargado del tratamiento, conforme al contrato de encargo de tratamiento (DPA) aplicable. No es responsable del tratamiento de los datos de los candidatos.

---

## 2. ¿Qué datos personales tratamos?

A través de Call Transcriber se tratan las siguientes categorías de datos personales:

### 2.1. Datos de los candidatos a un puesto de trabajo
- Nombre y apellidos.
- Dirección de correo electrónico.
- Teléfono.
- Cargo o puesto al que opta, notas, valoración y, en carpetas de clientes, los datos del trato (empresa, LinkedIn, seguimiento).
- **Grabación de audio de la entrevista (voz).**
- **Grabación de vídeo de la pantalla**, cuando la entrevista es por videollamada y se graba: incluye la **imagen** y la voz de los participantes.
- **Contenido de la entrevista** (transcripción y resumen), que puede incluir información sobre trayectoria profesional, formación, experiencia y, eventualmente, datos sobre la situación personal que el candidato decida compartir durante la conversación.
- **Comentarios** que los coaches autorizados escriban sobre la entrevista.

> **Advertencia sobre categorías especiales de datos:** La aplicación no está diseñada para recabar categorías especiales de datos (art. 9 RGPD: salud, origen étnico, opiniones políticas, religión, orientación sexual, etc.). No obstante, una entrevista en lenguaje libre podría contener este tipo de información, y la imagen de vídeo puede revelar algunas de ellas de forma incidental. El Responsable debe evitar inducir o registrar dichos datos y, en caso de que aparezcan, tratarlos conforme a las garantías reforzadas del RGPD. La voz y la imagen no se usan para identificar a nadie por medios biométricos.

### 2.2. Datos de los usuarios de la aplicación (reclutadores y coaches)
- Nombre y apellidos.
- Correo electrónico.
- Empresa.
- Credenciales de acceso: contraseña (guardada como hash, nunca en claro) o identificador de la cuenta de Google si se entra con Google.
- Registros de sesión y de actividad necesarios para la seguridad de la cuenta.

### 2.3. Datos de quien abre un enlace compartido
- Registro de aperturas y reproducciones del enlace (fecha y enlace usado). La aplicación no guarda la dirección IP, aunque el proveedor de nube puede tratarla en sus registros técnicos.

---

## 3. Finalidades del tratamiento

| Finalidad | Descripción |
|---|---|
| Grabación de la entrevista | Registrar el audio y, en su caso, el vídeo de la pantalla de la entrevista de trabajo. |
| Transcripción | Convertir el audio a texto mediante el proveedor de IA configurado en Ajustes → Motores de IA. |
| Generación de resúmenes e informes de evaluación | Elaborar resúmenes y valoraciones del candidato mediante el proveedor de IA configurado en Ajustes → Motores de IA. |
| Almacenamiento en la nube | Guardar entrevistas, grabaciones y textos para poder consultarlos desde cualquier equipo. |
| Revisión por coaches | Permitir que los coaches aprobados por el Responsable vean, escuchen y comenten las entrevistas. |
| Compartición con la empresa cliente | Poner la entrevista a disposición de la empresa para la que se hace la selección, mediante un enlace privado con caducidad. |
| Gestión del proceso de selección | Organizar candidatos, proyectos y resultados de las entrevistas. |
| Gestión de la cuenta de usuario | Permitir el acceso y uso de la aplicación por el reclutador y los coaches. |

La aplicación **no** utiliza los datos para decisiones totalmente automatizadas con efectos jurídicos en el sentido del art. 22 RGPD: los informes de IA son una ayuda a la valoración humana, y la decisión final de selección corresponde siempre a una persona.

---

## 4. Base jurídica del tratamiento

- **Consentimiento del candidato (art. 6.1.a RGPD):** la grabación de la voz, de la imagen (si se graba vídeo) y de la entrevista se realiza previo consentimiento informado, libre y específico del candidato, recabado antes de iniciar la grabación. El candidato puede aceptar el audio y rechazar el vídeo.
- **Interés legítimo del Responsable (art. 6.1.f RGPD):** la gestión del proceso de selección, la evaluación de candidaturas y su revisión por coaches y por la empresa cliente responden al interés legítimo del reclutador en cubrir un puesto de trabajo, ponderado frente a los derechos del candidato.
- **Ejecución de medidas precontractuales (art. 6.1.b RGPD):** en su caso, el tratamiento de los datos de contacto del candidato en el marco de un proceso de selección a petición del interesado.
- **Ejecución de contrato (art. 6.1.b RGPD):** para los datos de los usuarios reclutadores y coaches, necesarios para la prestación del servicio.

El candidato puede retirar su consentimiento en cualquier momento, sin que ello afecte a la licitud del tratamiento previo a su retirada.

---

## 5. Destinatarios y encargados del tratamiento

Los datos pueden ser comunicados a los siguientes proveedores que actúan como **encargados del tratamiento** por cuenta del Responsable, con contrato de encargo conforme al art. 28 RGPD:

> ⚠️ **El proveedor de IA lo elige el Responsable dentro de la propia aplicación**
> (Configuración → Motores de IA), y puede cambiarlo cuando quiera. Esta tabla debe
> rellenarse con **el que se esté usando de verdad**, no con el que venga por defecto.

| Encargado | Función | Ubicación de los servidores |
|---|---|---|
| **[PROVEEDOR DE TRANSCRIPCIÓN]** — p. ej. ElevenLabs (Scribe), Groq (Whisper), OpenAI, Deepgram | Convierte el audio de la entrevista en texto. **Recibe la grabación completa** (solo el audio, no el vídeo). | **Estados Unidos** en todos los proveedores incluidos por defecto |
| **[PROVEEDOR DE RESUMEN]** — p. ej. Groq, OpenAI, Anthropic | Genera el resumen de evaluación a partir de la transcripción. **Recibe el texto completo de la entrevista.** | **Estados Unidos** en todos los proveedores incluidos por defecto |
| **Convex** (Convex Labs, Inc.) | Toda la nube: base de datos (proyectos, candidatos con su contacto, notas, valoración y datos del trato, entrevistas, transcripciones, resúmenes, comentarios y enlaces compartidos), **archivos de audio y vídeo**, cuentas, sesiones, registro de accesos y la web de visualización. | Unión Europea (Irlanda, `aws-eu-west-1`). |
| **[PROVEEDOR DE CORREO, si se usa]** | Correos de verificación de cuenta y recuperación de contraseña. | [UBICACIÓN] |

Si el usuario entra con su **cuenta de Google**, Google recibe la petición de inicio de sesión como responsable independiente de ese tratamiento.

La aplicación admite además un proveedor de IA **personalizado**: si el Responsable configura
una URL propia (un servidor suyo o un modelo local), el audio y el texto no salen de esa
infraestructura y esta tabla debe reflejarlo.

Las **claves de los proveedores de IA** no se suben a la nube: viven solo en el equipo del usuario.

No se realizan otras cesiones de datos a terceros salvo obligación legal.

### 5.1. Dónde se guardan las grabaciones

- **En el equipo del usuario**, en la carpeta `Documentos/CallTranscriber`: el audio y, cuando
  se graba pantalla, el **vídeo**.
- **En el almacén de archivos de Convex**, sin direcciones públicas: la copia en la nube del
  audio y del vídeo, para que los vean los coaches y la empresa cliente. Los archivos se sirven
  con un permiso temporal de 1 hora que se vuelve a comprobar en cada petición.
- La transcripción, el resumen y los comentarios se guardan en **Convex**.

El Responsable controla el acceso físico y lógico al equipo local y debe adoptar medidas
de seguridad adecuadas (cifrado de disco, control de acceso).

### 5.2. Quién más puede ver las entrevistas

- **Coaches.** El Responsable puede aprobar a otras personas con cuenta en la aplicación para
  que vean, escuchen y comenten las entrevistas de un proyecto. El acceso lo concede y lo
  retira el propietario. Si el coach no pertenece a la organización del Responsable, **es una
  comunicación de datos personales**: debe estar justificada, quedar documentada y el coach
  debe comprometerse a la confidencialidad.
- **Empresa cliente.** El Responsable puede generar un **enlace privado** para la empresa para
  la que hace la selección. El enlace caduca a los **7 días**, puede renovarse y puede anularse
  en cualquier momento. Quien tenga el enlace puede ver la entrevista sin cuenta, por lo que
  debe enviarse solo a la persona destinataria y no reenviarse.

---

## 6. Transferencias internacionales de datos

Todos los proveedores de IA incluidos por defecto en la aplicación (ElevenLabs, Groq,
OpenAI, Deepgram, Anthropic) tienen sus servidores en **Estados Unidos**, así que usar
cualquiera de ellos implica una **transferencia internacional de datos personales** fuera
del Espacio Económico Europeo.

**Convex es una empresa estadounidense.** Aunque los datos se alojen en la UE (región de
Irlanda), su personal y algunos de sus subencargados (soporte, observabilidad) pueden acceder
desde Estados Unidos.

Estas transferencias se amparan, según corresponda, en:

- Las **Cláusulas Contractuales Tipo (CCT / SCC)** aprobadas por la Comisión Europea (Decisión de Ejecución (UE) 2021/914), que incorpora el acuerdo de encargo de Convex (**a verificar por el Responsable**), y/o
- Los mecanismos de adecuación vigentes (p. ej., adhesión del proveedor al marco *EU-U.S. Data Privacy Framework*, en caso de estar certificado — **a verificar por el Responsable**).

> El Responsable debe verificar y documentar el mecanismo de transferencia vigente con cada proveedor, así como realizar, cuando proceda, una evaluación de impacto de las transferencias (TIA).

---

## 7. Plazos de conservación

Los datos se conservarán durante el tiempo necesario para las finalidades indicadas. Los criterios concretos se detallan en la **Política de Retención y Supresión** de la aplicación. Con carácter orientativo:

- **Grabaciones de audio y vídeo, transcripciones, resúmenes y comentarios:** se conservan sin fecha de caducidad fija **mientras sigan siendo necesarios** para la finalidad por la que se grabaron (el proceso de selección, su revisión por coaches y, con consentimiento, futuros procesos), y mientras la cuenta del Responsable siga activa. El Responsable revisa **[PERIODICIDAD, p. ej. cada 12 meses]** si siguen siéndolo y suprime los que no.
- Datos de candidatos **no seleccionados:** [PLAZO O CRITERIO] desde la finalización del proceso, salvo consentimiento para conservarlos para futuros procesos.
- Datos de candidatos **contratados:** durante la relación laboral y los plazos legales aplicables posteriores.
- **Enlaces compartidos con la empresa cliente:** caducan a los 7 días salvo renovación.
- **Cuentas de usuario:** mientras la cuenta esté activa.

En cualquier caso, los datos se suprimen **cuando el interesado lo solicita** (salvo obligación legal de conservarlos) y al cerrar la cuenta, tanto localmente como en la nube (Convex). En la nube, lo borrado **se oculta en el momento** y **se elimina definitivamente a los 7 días**, en la limpieza nocturna; queda una fila vacía con identificadores internos, fechas y campos técnicos (ver la Política de Retención). Los datos de la cuenta y del espacio los elimina el administrador de la nube a petición: la aplicación no tiene un botón para cerrar la cuenta.

---

## 8. Derechos de los interesados

Los candidatos y usuarios pueden ejercer los siguientes derechos:

- **Acceso:** conocer qué datos suyos se tratan.
- **Rectificación:** corregir datos inexactos o incompletos.
- **Supresión ("derecho al olvido"):** solicitar la eliminación de sus datos, incluidas las grabaciones de audio y vídeo.
- **Oposición:** oponerse al tratamiento basado en interés legítimo.
- **Portabilidad:** recibir sus datos en un formato estructurado y de uso común.
- **Limitación del tratamiento:** solicitar que se restrinja el tratamiento en determinados supuestos.
- **Retirada del consentimiento:** en cualquier momento, sin efecto retroactivo.
- **No ser objeto de decisiones individuales automatizadas** con efectos jurídicos (art. 22 RGPD).

### Cómo ejercer los derechos
Mediante solicitud dirigida a:
- **Correo electrónico:** [EMAIL DE EJERCICIO DE DERECHOS]
- **Dirección postal:** [DIRECCIÓN POSTAL]

Se podrá solicitar la acreditación de identidad. La respuesta se facilitará en el plazo máximo de **un mes**, prorrogable conforme al RGPD.

### Reclamación ante la autoridad de control
Si considera que sus derechos no han sido atendidos, puede reclamar ante la **Agencia Española de Protección de Datos (AEPD)** — www.aepd.es — o ante la autoridad de control competente.

---

## 9. Medidas de seguridad

El Responsable y los encargados aplican medidas técnicas y organizativas apropiadas conforme al art. 32 RGPD: cifrado en tránsito y en reposo, cuentas individuales, acceso de coaches solo tras aprobación del propietario, enlaces para clientes privados y con caducidad, archivos de audio y vídeo en un almacenamiento privado servido con un permiso temporal de 1 hora que se comprueba en cada petición, y claves de IA que no salen del equipo del usuario. El Responsable es responsable de la seguridad del equipo local donde se guarda la copia de las grabaciones.

---

## 10. Modificaciones

Esta política podrá actualizarse para adaptarla a cambios normativos o funcionales. La versión vigente será la publicada en [UBICACIÓN / URL].

**Última actualización:** [FECHA]
