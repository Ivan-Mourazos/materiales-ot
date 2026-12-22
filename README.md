# Reserva de materiales

Web app para generar reservas de materiales compatibles con el proceso de RPS.

## Puesta en marcha (desarrollo)

```bash
pnpm install        # instalar dependencias
pnpm build          # compilar el frontend con Vite
pnpm dev            # arrancar el servidor Express (node src/server.js)
```

Copia `.env.example` a `.env` y rellena los valores antes de arrancar.

---

## Despliegue en producción con PM2

### 1. Prerrequisitos en el servidor IT

```bash
# Node.js ≥ 20 LTS ya instalado
npm install -g pm2
npm install -g pnpm   # si no está disponible
```

### 2. Preparar la aplicación

```bash
# En el directorio del proyecto:
pnpm install --frozen-lockfile   # instala solo lo que está en el lockfile
pnpm build                        # genera dist/ con el frontend compilado
```

### 3. Configurar `.env`

```env
PORT=4200
DB_SERVER=192.168.0.124
DB_PORT=1433
DB_USER=lectura
DB_PASSWORD=lectura
DB_DATABASE=RPSNext
DB_COMPANY=001
EXPORT_DIRECTORY=/mnt/oftecnica/Oficina Tecnica/VARIOS/SUBIDA DE MATERIALES
ORDER_ARCHIVE_ROOT=/mnt/oftecnica/Oficina Tecnica
```

### 4. Arrancar con PM2

Usa siempre `ecosystem.config.cjs` — es lo único que arranca en modo `fork` con
`NODE_ENV=production` de forma fiable en este servidor:

```bash
pm2 start ecosystem.config.cjs
pm2 save
```

> ⚠️ No arranques con `pm2 start src/server.js --name materiales-ot` ni con
> `pm2 start npm -- run start` directamente: sin `NODE_ENV=production` el
> servidor intenta levantar Vite en modo desarrollo y, si falla, la web se
> queda en pantalla en blanco/negro. Además, sin `exec_mode: fork` explícito
> PM2 puede arrancar el proceso en modo clúster, que no es compatible con el
> resto de apps de este servidor. `ecosystem.config.cjs` ya fija ambas cosas —
> si necesitas cambiar el puerto, el `cwd` o cualquier otra opción, edita ese
> archivo en vez de pasar flags a mano en el comando `pm2 start`.

`cwd` en `ecosystem.config.cjs` está fijado a `/webs/materiales-ot`; si el
proyecto vive en otra ruta en el servidor, actualiza ese valor antes de
arrancar.

### 5. Comandos útiles de PM2

| Acción | Comando |
|--------|---------|
| Ver estado | `pm2 status` |
| Ver logs en vivo | `pm2 logs materiales-ot` |
| Reiniciar | `pm2 restart materiales-ot` |
| Parar | `pm2 stop materiales-ot` |
| Eliminar proceso | `pm2 delete materiales-ot` |

### 6. Arranque automático al reiniciar el sistema

```bash
pm2 startup          # genera el comando systemd/init — ejecútalo como indica la salida
pm2 save             # guarda la lista de procesos activos
```

Con esto PM2 relanzará `materiales-ot` automáticamente si el servidor se reinicia.

### 7. Actualizar la aplicación

```bash
cd /webs/materiales-ot
git pull
pnpm install --frozen-lockfile
pnpm build
pm2 restart materiales-ot
```

Si `ecosystem.config.cjs` ha cambiado (nuevas variables, cambio de `cwd`,
etc.), `pm2 restart` no relee el archivo — hay que recargarlo entero:

```bash
pm2 delete materiales-ot
pm2 start ecosystem.config.cjs
pm2 save
```

---

## Guardado en carpetas de red

En Windows se puede configurar una ruta UNC directamente:

```env
EXPORT_DIRECTORY=\\192.168.0.128\Oftecnica\Oficina Tecnica\VARIOS\SUBIDA DE MATERIALES
ORDER_ARCHIVE_ROOT=\\192.168.0.128\Oftecnica\Oficina Tecnica
```

En Linux no se debe poner la ruta UNC en `.env`. El servidor debe montar la carpeta compartida SMB/CIFS en una ruta local y usar esa ruta montada:

```env
EXPORT_DIRECTORY=/mnt/oftecnica/Oficina Tecnica/VARIOS/SUBIDA DE MATERIALES
ORDER_ARCHIVE_ROOT=/mnt/oftecnica/Oficina Tecnica
```

Ejemplo de montaje para IT:

```bash
sudo mkdir -p /mnt/oftecnica
sudo mount -t cifs "//192.168.0.128/Oftecnica" /mnt/oftecnica \
  -o username=USUARIO,password=PASSWORD,iocharset=utf8,file_mode=0664,dir_mode=0775
```

Para producción conviene dejarlo en `/etc/fstab` o en una unidad `systemd` con reconexión automática. El usuario que ejecuta Node debe poder crear y sobrescribir archivos en esas carpetas.

La app avisa en `/api/health` y bloquea el guardado si se configura una ruta UNC de Windows estando en Linux.

### Documentos de RPS (pestaña «Documentos» de la ficha de artículo)

RPS guarda las fichas técnicas y certificados como rutas de red (`file://\\192.168.0.128\RPS\COMPRAS\...`).
El navegador no puede abrir esas rutas desde una web, así que los sirve el propio servidor: la vista previa
abre PDF, imágenes y texto en el visor de la web (el de CoordinaOT, con pdf.js) y el resto de formatos se descarga.
En Windows funciona sin configurar nada; en Linux hay que montar la carpeta compartida **RPS** (es otra
distinta de `Oftecnica`) y decir dónde está. Basta con permiso de **lectura**:

En el servidor de TGM se usa la misma cuenta que ya monta `Oftecnica` (`/etc/cifs-oftecnica.cred`).
Línea de `/etc/fstab` (`iocharset=utf8` es necesario: hay carpetas con «Ñ», como `DISEÑOS+ARTICULOS`):

```fstab
//192.168.0.128/RPS /mnt/rps-documentos cifs credentials=/etc/cifs-oftecnica.cred,iocharset=utf8,uid=0,gid=0,file_mode=0755,dir_mode=0755,soft,nounix,serverino,mapposix,actimeo=1,_netdev,nofail,ro 0 0
```

```bash
sudo mkdir -p /mnt/rps-documentos && sudo mount /mnt/rps-documentos
```

```env
RPS_SHARE_ROOT=/mnt/rps-documentos
```

Tras cambiar `.env`, `pm2 restart materiales-ot`. Se comprueba en `/api/health`: `"rpsDocuments": true`. Mientras no esté montada,
la ficha no muestra vistas previas y solo deja copiar la ruta. El servidor nunca sirve nada fuera de esa carpeta.

---

## Copias de seguridad de modelos y borradores

Antes de cada guardado de `data/models.json` o `data/drafts.json`, la web copia la
versión anterior a `data/backups/`, con la fecha en el nombre
(`models-2026-10-09T08-53-12-123Z-000004.json`). Se conservan las 30 más recientes
de cada archivo. `data/` no está en git: estas copias solo existen en el servidor.

Para volver a una versión anterior:

```bash
pm2 stop materiales-ot
cp data/backups/models-<fecha>.json data/models.json   # o drafts-<fecha>.json → data/drafts.json
pm2 restart materiales-ot
```
