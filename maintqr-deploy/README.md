# MaintQr System — Guía de despliegue gratuito

Este paquete ya está probado y compila correctamente. No necesitas tocar el código.

## Opción A — Vercel (recomendada, la más simple)

1. Crea una cuenta gratis en **https://vercel.com** (puedes entrar con tu correo, no pide tarjeta).
2. Instala su herramienta de línea de comandos (una sola vez):
   ```
   npm install -g vercel
   ```
3. Dentro de esta carpeta, ejecuta:
   ```
   vercel
   ```
4. Te hará 3-4 preguntas simples (acepta las opciones por defecto con Enter). Al final te entrega un link tipo:
   `https://maintqr-system-tuusuario.vercel.app`
5. Comparte ese link con tu equipo. Cada vez que quieras actualizarlo, vuelve a correr `vercel --prod`.

### Para restringir el acceso (recomendado por los datos de SAP)
En el panel de Vercel → tu proyecto → **Settings → Deployment Protection**, activa "Password Protection" (disponible en el plan gratuito por tiempo limitado) o "Vercel Authentication" para que solo la gente de tu organización pueda entrar.

## Opción B — Netlify (alternativa igual de simple)

1. Ejecuta primero:
   ```
   npm install
   npm run build
   ```
2. Ve a **https://app.netlify.com/drop**
3. Arrastra la carpeta `dist` (la que se generó) directamente a esa página.
4. Netlify te da un link público al instante. Puedes agregar contraseña en **Site settings → Access control**.

## Opción C — GitHub Pages (si ya usas GitHub)

1. Sube esta carpeta a un repositorio de GitHub.
2. En Settings → Pages, activa GitHub Pages apuntando a la rama y carpeta `dist` (después de correr `npm run build`).
3. Nota: GitHub Pages no soporta contraseñas — solo úsalo si no te preocupa que el link sea público.

## Antes de compartir con tu equipo

- Los datos que pegues en la pestaña "Cargar Datos" **solo viven en el navegador de quien los pega** — no se guardan en ningún servidor. Cada persona que abra el link tiene que pegar sus propios datos.
- Si quieres que los datos se compartan automáticamente entre varias personas, eso ya requiere una base de datos real (lo que decidimos evitar por ahora). Avísame si más adelante quieres dar ese paso.

## Comandos de referencia

```
npm install       # instala dependencias (una sola vez)
npm run dev       # para probarlo en tu computadora antes de publicar
npm run build     # genera la carpeta dist/ lista para subir
```
