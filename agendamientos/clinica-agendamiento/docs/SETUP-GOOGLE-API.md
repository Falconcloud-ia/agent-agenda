# Configuración de Google Calendar API

Guía paso a paso para conectar la demo de Clínica Dental Sonrisa con tu cuenta real de Google Calendar.

---

## Prerrequisitos

- Cuenta de Google (personal o de trabajo)
- Node.js ≥ 18 instalado
- App corriendo en `http://localhost:5173` (puerto por defecto de Vite)

---

## Paso 1 — Crear proyecto en Google Cloud Console

1. Ve a [console.cloud.google.com](https://console.cloud.google.com)
2. Clic en el selector de proyectos (esquina superior izquierda) → **"Nuevo proyecto"**
3. Nombre: `clinica-dental-demo`
4. Clic en **"Crear"** y espera 10–15 segundos

---

## Paso 2 — Habilitar Google Calendar API

1. En el menú lateral: **"APIs y servicios"** → **"Biblioteca"**
2. Busca `Google Calendar API`
3. Clic en el resultado → **"Habilitar"**

---

## Paso 3 — Crear credenciales OAuth 2.0

> Las credenciales OAuth permiten que los usuarios autoricen a la app a acceder a su calendario.

1. **"APIs y servicios"** → **"Credenciales"** → **"+ Crear credenciales"** → **"ID de cliente de OAuth 2.0"**

2. Si aparece la pantalla de configuración del consentimiento:
   - Tipo de usuario: **Externo**
   - Nombre de la app: `Clínica Dental Sonrisa Demo`
   - Correo de soporte: tu correo
   - Guardar y continuar (las demás secciones son opcionales)

3. De vuelta en credenciales, selecciona tipo: **Aplicación web**

4. En **"Orígenes de JavaScript autorizados"**, agrega:
   ```
   http://localhost:5173
   ```

5. En **"URI de redireccionamiento autorizados"**, agrega:
   ```
   http://localhost:5173
   ```

6. Clic en **"Crear"**

7. Copia el **Client ID** (formato: `xxxxx.apps.googleusercontent.com`)

---

## Paso 4 — Crear API Key

> La API Key se usa para llamadas de solo lectura y para cargar el cliente de Calendar.

1. **"+ Crear credenciales"** → **"Clave de API"**
2. Se genera automáticamente — cópiala
3. (Recomendado) Clic en **"Editar"** → restricciones:
   - **Restricciones de aplicación**: Sitios web HTTP → agrega `http://localhost:5173`
   - **Restricciones de API**: Google Calendar API

---

## Paso 5 — Configurar variables de entorno

1. En la raíz del proyecto, copia el archivo de ejemplo:
   ```bash
   cp .env.example .env
   ```

2. Abre `.env` y completa:
   ```env
   VITE_GOOGLE_CLIENT_ID=tu-client-id.apps.googleusercontent.com
   VITE_GOOGLE_API_KEY=tu-api-key
   VITE_GOOGLE_CALENDAR_ID=primary
   VITE_DATA_MODE=hybrid
   ```

   > `primary` usa el calendario principal del usuario que se autentique.
   > Para un calendario dedicado a la clínica, crea uno en Google Calendar y usa su ID
   > (Configuración del calendario → Integraciones → ID del calendario).

---

## Paso 6 — Importar datos de demo a Google Calendar

Para poblar tu calendario con citas de ejemplo antes de la demo:

1. En el proyecto, el archivo de citas de demo está en:
   ```
   src/public/dummy-calendar.ics
   ```

2. Ve a [calendar.google.com](https://calendar.google.com)

3. Clic en el ícono de configuración (⚙️) → **"Importar y exportar"**

4. En **"Importar"**, selecciona `dummy-calendar.ics`

5. Elige el calendario destino (recomendado: crear uno nuevo llamado `Clínica Dental Sonrisa Demo`)

6. Clic en **"Importar"** — deberías ver ~40 eventos en las próximas 2 semanas

---

## Paso 7 — Ejecutar la app y autorizar acceso

1. Inicia el servidor de desarrollo:
   ```bash
   npm run dev
   ```

2. Abre `http://localhost:5173`

3. Ve a la pestaña **"Calendario"** (ícono 📅)

4. Clic en **"Conectar Google Calendar"**

5. Aparecerá el popup de OAuth de Google — inicia sesión y **"Autorizar"**

6. La app cargará los eventos del calendario y los mostrará sobre las citas locales

---

## Solución de problemas

### Error: "redirect_uri_mismatch"
- Verifica que `http://localhost:5173` esté en los **Orígenes de JavaScript autorizados**
- Asegúrate de no estar usando otro puerto

### Error: "idpiframe_initialization_failed" / "Not a valid origin"
- Borra la caché del navegador (`Ctrl+Shift+Delete`)
- Espera 5 minutos tras guardar los cambios en Google Cloud (puede tardar en propagar)

### La app dice "Google Calendar no configurado"
- Verifica que `.env` exista (no solo `.env.example`)
- Las variables deben tener el prefijo `VITE_` (no `REACT_APP_`)
- Reinicia `npm run dev` después de editar `.env`

### La autenticación abre popup pero no avanza
- Asegúrate de que el popup no esté bloqueado por el navegador
- Usa Chrome o Firefox en modo normal (no incógnito)

---

## Notas de seguridad para producción

> Esta demo usa autenticación implícita del lado del cliente, adecuada para demos y desarrollo.
> En un entorno de producción real se recomienda:
>
> - Usar un backend con OAuth 2.0 authorization code flow
> - Guardar tokens de forma segura (no en localStorage)
> - Restringir el API Key a dominios específicos
> - Usar Service Account si el calendario es de la empresa (sin intervención del usuario)
