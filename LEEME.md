# App Academia Formativa de Fútbol Concón

Esta es una app web instalable, de código abierto (licencia MIT), para:

- **Inscripción rápida**: el apoderado crea su cuenta e inscribe a su hijo o hija en 1 minuto. Solo se piden los datos mínimos: nombre y apellidos del alumno, categoría, nombre, teléfono y correo del apoderado, y las autorizaciones de datos e imagen.
- **Asistencia al minuto**: el profe marca P / T / A / J (presente, atraso, ausente, justificado) y queda guardada la hora exacta y quién marcó. Si en la cancha no hay señal, la marca queda guardada en el teléfono y se envía sola al volver la conexión.
- **Fotos de verificación**: foto grupal por sesión, comprimida, con fecha, hora, categoría y profesor estampados en la imagen. Las fotos son privadas: solo las ven profes y administradores.
- **Sesiones de entrenamiento**: se crean una por una o como calendario completo (por ejemplo, todos los martes y jueves de enero), con objetivo, ejercicios y planificación vinculada.
- **Planificaciones**: se suben archivos PDF, Word, Excel, PowerPoint o imágenes, ordenados por mes y categoría.
- **Fichas de alumnos**: nombre, categoría, apoderado, autorizaciones, % de asistencia, historial y observaciones del profe (internas o visibles para el apoderado).
- **Exportar a Excel**: planilla mensual (alumno × sesión), detalle con la hora de cada marca y listado de alumnos.

| Rol | Qué puede hacer |
|---|---|
| **Apoderado** | Inscribir a sus hijos, editar sus fichas, ver su asistencia, los próximos entrenamientos y las observaciones marcadas como visibles |
| **Profe** | Todo lo de sesiones, asistencia, fotos, planificaciones, fichas y exportación |
| **Admin** | Lo mismo que un profe, más dar permisos a usuarios y editar categorías |

Las categorías vienen precargadas: **Sub-10 (8 a 10 años)** y **Sub-12 (10 a 12 años)**. El apoderado elige la categoría al inscribir. Se pueden ajustar en *Más → Categorías*.

---

## Puesta en marcha (unos 30 minutos, todo gratis)

Necesitas dos cuentas gratuitas: **Supabase**, donde viven los datos y las fotos, y **GitHub**, donde se publica la app.

### 1. Crear la base de datos en Supabase

1. Entra a <https://supabase.com>, crea una cuenta y luego un proyecto (**New project**).
   - Nombre: `academia-concon`. Región: **South America (São Paulo)**. Guarda bien la clave de la base de datos.
2. En el menú izquierdo abre **SQL Editor → New query**, pega todo el contenido del archivo `supabase/schema.sql` y presiona **Run**. Debe aparecer *Success*.
3. Ve a **Project Settings → API** (también puede aparecer como *Data API* o *API Keys*) y copia:
   - **Project URL**, por ejemplo `https://abcd1234.supabase.co`
   - la clave **anon public**. Es pública por diseño; lo que protege los datos son las reglas del `schema.sql`.

### 2. Poner tus datos en la app

Abre `config.js` y reemplaza:

```js
SUPABASE_URL: 'https://abcd1234.supabase.co',
SUPABASE_ANON_KEY: 'eyJhbGciOi...la-clave-anon...',
```

En ese mismo archivo puedes cambiar el lugar, el horario y los días de entrenamiento que se proponen por defecto.

### 3. Publicar la app en GitHub Pages

1. Crea una cuenta en <https://github.com> y luego un repositorio **público** llamado `academia-concon`.
2. En el repositorio entra a **Add file → Upload files**, arrastra **todos** los archivos y carpetas de este proyecto y presiona **Commit changes**.
3. Ve a **Settings → Pages**. En *Source* elige **Deploy from a branch**, luego la rama **main**, carpeta **/ (root)**, y presiona **Save**.
4. En 1 o 2 minutos la app queda publicada en `https://TU-USUARIO.github.io/academia-concon/`.

Netlify o Vercel también sirven: basta con arrastrar la carpeta.

### 4. Conectar la dirección de la app con Supabase

En Supabase, abre **Authentication → URL Configuration**:

- **Site URL**: `https://TU-USUARIO.github.io/academia-concon/`
- **Redirect URLs**: agrega esa misma dirección.

Esto permite que funcionen los correos de confirmación y de “Olvidé mi clave”.

> **Importante para la captación masiva:** el correo que trae Supabase de fábrica permite muy pocos envíos por hora. Hay dos alternativas:
> - **Más simple:** en **Authentication → Sign In / Providers → Email**, desactiva **Confirm email**. Los apoderados entran apenas crean su cuenta.
> - **Más formal:** configura un correo propio en **Authentication → SMTP Settings** (por ejemplo Brevo o Resend, que tienen planes gratuitos).

### 5. Hacerte administrador

1. Abre la app, toca **Crear cuenta** y regístrate.
2. En Supabase, abre **SQL Editor** y ejecuta esto, con tu correo:

   ```sql
   update public.profiles set rol = 'admin' where email = 'tu-correo@ejemplo.cl';
   ```

3. Recarga la app. Ya eres administrador.

### 6. Sumar a los profes

Cada profe (Carlos, Waldo, Sebastián…) crea su cuenta en la app. Después tú entras a **Más → Usuarios y permisos** y le cambias el rol a **profe**.

### 7. Instalar en el teléfono

- **Android (Chrome):** abre el enlace, toca el menú ⋮ y elige **Instalar app**.
- **iPhone (Safari):** abre el enlace, toca **Compartir** y elige **Agregar a pantalla de inicio**.

Para los apoderados, el enlace de inscripción está en **Más → Enlace de inscripción**, con un botón para enviarlo por WhatsApp.

---

## Uso diario (profe)

1. **Antes de que empiece el mes:** en *Sesiones → Calendario*, crea todas las sesiones de martes y jueves para Sub-10 y Sub-12.
2. **En la cancha:** en *Hoy*, toca la sesión y luego **Tomar asistencia**. Marca a cada alumno a medida que llega: la hora queda registrada. **Sin marcar → Presente** sirve para marcar a todos los que faltan de una vez.
3. **Toma una foto grupal** con **📷 Tomar o subir foto**. Los alumnos con 📵 no tienen autorización de imagen: déjalos fuera del encuadre.
4. **Al terminar:** toca **Finalizar sesión**. Los que quedaron sin marcar pasan a *ausente*.
5. **Fin de mes:** en *Más → Exportar a Excel*, descarga la planilla mensual para informes o rendiciones.

Los íconos de la lista significan: 📵 el alumno no tiene autorización de imagen; ⏳ la marca está guardada en el teléfono, a la espera de señal.

## Límites del plan gratuito de Supabase

- 500 MB de base de datos y 1 GB de archivos. Una foto pesa unos 300–500 KB, así que con 2 categorías, 2 sesiones por semana y 2 fotos por sesión se usan unos 150–200 MB al año.
- Si el proyecto pasa una semana **sin ningún uso**, por ejemplo en vacaciones, Supabase lo pausa. No se pierde nada: se reactiva con el botón **Restore** del panel.
- Conviene que al cierre de cada año el administrador descargue las planillas en Excel como respaldo.

## Datos personales de menores

- La ficha guarda solo lo mínimo: nombre y apellidos del alumno, su categoría, y el nombre, teléfono y correo del apoderado. No se piden RUT, fecha de nacimiento, dirección, colegio ni datos de salud.
- La inscripción exige aceptar el uso de los datos solo para la inscripción y el control de asistencia, y pide por separado la autorización de imagen.
- Las fotos y las planificaciones están en almacenamiento **privado**. Las fotos solo pueden verlas profes y administradores, a través de enlaces que vencen en una hora.
- Cada apoderado ve solamente a sus propios hijos.
- Si un apoderado pide eliminar los datos de su hijo o hija, un administrador puede hacerlo con **Eliminar ficha** en la ficha del alumno.

## Archivos del proyecto

```
index.html            estructura de la app
app.js                toda la lógica (JavaScript sin compilación)
styles.css            diseño
config.js             ← tu URL y clave de Supabase
manifest.webmanifest  datos para instalar como app
sw.js                 funcionamiento sin señal
icons/                íconos y logo Oficina de Deportes
fonts/                tipografías Anton y Montserrat (licencia OFL)
supabase/schema.sql   base de datos, permisos y almacenamiento
LICENSE               licencia MIT (código abierto)
```

**Para actualizar la app:** sube los archivos modificados a GitHub y aumenta la versión en `sw.js` (`academia-v1` → `academia-v2`). Así los teléfonos cargan la versión nueva.
