# Laboratorio de Sistemas Operativos con Docker y WSL2

**Universidad del Valle · Sede Tuluá · Ingeniería de Sistemas · Sistemas Operativos**

**Integrantes del grupo:**
- **David Cordoba Garzon** — Código `2559903-3743`
- **Juan Jose Quevedo Piedrahita** — Código `2559861-3743`

Entorno controlado de cinco contenedores orquestados con **Docker Compose** sobre **Ubuntu en WSL2** desde Windows. **Nginx** publica un panel web responsivo e interactivo y actúa como proxy inverso hacia una API en **Node.js + Express**, que recolecta muestras de uso de **CPU, memoria RAM y disco** cada 5 segundos y las almacena durante 24 horas en **PostgreSQL**. **pgAdmin 4** permite administrar y consultar la base de datos desde el navegador, mientras que **JupyterLab (Python)** ejecuta un cuaderno de análisis conectándose a la API por la red interna de Docker.

- **Guía paso a paso entregable (PDF):** [docs/Guia-de-laboratorio.pdf](docs/Guia-de-laboratorio.pdf)
- **Demostración pública en Cloudflare Pages:** https://laboratorio-contenedores-wsl2.pages.dev/
- **Demostración pública en GitHub Pages:** https://juanjosequevedo.github.io/laboratorio-contenedores-wsl2/
  *(Muestra una captura real y fechada de 60 mediciones tomadas del entorno Docker en WSL2; permanece accesible aunque el computador local esté apagado. Con Docker activo en el equipo local, el monitoreo en vivo opera en `http://localhost:8080`.)*

![Monitor de recursos con lecturas reales](docs/evidencias/panel.png)

---

## Arquitectura del entorno

```text
Windows · Navegador web (interfaz loopback 127.0.0.1)
  ├─ 127.0.0.1:8080 ──► web (Nginx) ── /api/* ──► api:3000 (Node.js + Express) ──► db:5432 (PostgreSQL 17)
  ├─ 127.0.0.1:5050 ──► pgadmin (pgAdmin 4) ─────────────────────────────────────► db:5432
  └─ 127.0.0.1:8888 ──► jupyter (JupyterLab · Python 3.12) ──────────────────────► api:3000
```

| Servicio Compose | Imagen / Construcción | Puerto en Windows | Acceso en red interna | Volumen / Montaje |
| :--- | :--- | :--- | :--- | :--- |
| `web` | `nginx:stable-alpine` | `127.0.0.1:8080` | `web:80` | `./web` y `./nginx/default.conf` (`ro`) |
| `api` | `./api` (`node:24-alpine`) | No expuesto al host | `api:3000` | Sin estado (escribe en `db`) |
| `db` | `postgres:17-alpine` | No expuesto al host | `db:5432` | Volumen `datos` + `./db/iniciar.sh` (`ro`) |
| `pgadmin` | `dpage/pgadmin4:9.19` | `127.0.0.1:5050` | `pgadmin:80` | Volumen `preferencias` + `./pgadmin/servers.json` (`ro`) |
| `jupyter` | `./jupyter` (`python:3.12-slim`) | `127.0.0.1:8888` | `jupyter:8888` | Volumen `cuadernos` (`recursos.ipynb`) |

### Alcance exacto de las métricas y decisión de diseño

- **Procesador (CPU — Linux en WSL2):** porcentaje global de uso entre dos lecturas sucesivas de `/proc/stat`, descontando `idle` e `iowait`. Representa la actividad de los procesadores lógicos asignados a la máquina virtual Linux compartida en WSL2.
- **Memoria RAM (Linux en WSL2):** calculada como `100 × (MemTotal − MemAvailable) / MemTotal` a partir de `/proc/meminfo` del kernel Linux en WSL2.
- **Disco raíz (Contenedor de la API):** calculado mediante `statfs('/')` como `100 × (blocks − bfree) / blocks` sobre el sistema de archivos raíz visible desde el contenedor `api`.
- **Integración Node.js/Express + Python:** el enunciado recomienda Python para el monitoreo (dejándolo libre) y exige expresamente un servidor de aplicaciones en **Node.js con Express** conectado a **PostgreSQL**, además de **JupyterLab**. Para evitar duplicar recolectores sobre `/proc`, el muestreo cada 5 s y los endpoints JSON (`GET /api/salud` y `GET /api/metricas`) se unifican en **Express** usando el rol de mínimo privilegio `monitor`, mientras que **Python 3.12** en **JupyterLab** consulta `http://api:3000/api/metricas` para inspeccionar y analizar las lecturas reales.

---

## Estructura del proyecto

```text
entorno-contenedores/
├── docker-compose.yml       # Orquestación de los 5 servicios, red bridge y 3 volúmenes
├── .env.example             # Plantilla pública de variables y puertos (sin secretos)
├── .gitignore               # Excluye .env, node_modules, cachés y registros locales
├── .gitattributes           # Garantiza saltos de línea LF en scripts Linux al clonar en Windows
├── scripts/configurar.sh    # Genera .env privado (permisos 0600) con claves aleatorias
├── web/                     # Interfaz HTML5, hoja de estilos, gráfica Canvas y equipo.json
├── nginx/default.conf       # Servidor estático y proxy inverso /api/ con DNS interno 127.0.0.11
├── api/                     # Dockerfile (USER node), package-lock.json y servidor Express
├── db/iniciar.sh            # Script de arranque SQL: crea rol monitor, tabla muestras y permisos
├── pgadmin/servers.json     # Pre-registro del servidor PostgreSQL ("Laboratorio WSL2")
├── jupyter/                 # Dockerfile (USER estudiante) y cuaderno recursos.ipynb
└── docs/                    # Guia-de-laboratorio.pdf y capturas en docs/evidencias/
```

---

## Requisitos previos

- Windows 10/11 con virtualización activa en BIOS/UEFI y **WSL2**.
- Distribución **Ubuntu** en WSL2 con `systemd` activo como PID 1.
- Conexión a Internet durante la primera construcción de imágenes.
- Referencia verificada en este laboratorio: **Ubuntu 26.04.1 LTS (WSL2)**, **Docker Engine 29.1.3**, **Docker Compose v2.40.3** y **Git 2.53.0** (también compatible con Ubuntu 22.04/24.04 LTS o Docker Desktop con integración WSL2).

---

## Pasos de instalación (desde cero)

### 1. Verificar o instalar WSL2 desde Windows

En **PowerShell (Windows)**, comprueba que Ubuntu aparezca con `VERSION 2`:

```powershell
wsl --list --verbose
```

Si aún no tienes Ubuntu instalado, abre **PowerShell como Administrador**, instálalo, reinicia si Windows lo solicita y crea tu usuario Linux:

```powershell
wsl --install -d Ubuntu
```

### 2. Instalar Docker Engine, Docker Compose y Git en Ubuntu

Abre la terminal **Bash de Ubuntu (WSL2)**. Comprueba que `systemd` sea el proceso inicial (`PID 1`) e instala el motor Docker, el plugin Compose v2, Buildx, Git y herramientas de red:

```bash
ps -p 1 -o comm=
sudo apt update
sudo apt install -y docker.io docker-compose-v2 docker-buildx git openssl curl
```

Habilita e inicia el servicio Docker (o levántalo manualmente con `sudo systemctl start docker` cuando abras una nueva sesión en WSL2 sin arranque automático) y verifica las versiones instaladas:

```bash
sudo systemctl enable --now docker
sudo systemctl start docker
systemctl is-active docker
sudo docker version
sudo docker compose version
git --version
```

> **Permisos de usuario en Ubuntu (opcional):** por defecto el socket `/var/run/docker.sock` pertenece a `root:docker`. Puedes ejecutar Docker anteponiendo `sudo` (como en los bloques siguientes, que funcionan de inmediato en cualquier instalación limpia) o autorizar tu usuario habitual con `sudo usermod -aG docker "$USER"` y `newgrp docker` para ejecutar `docker` sin `sudo`. Mantén siempre los archivos del proyecto y Git bajo tu usuario normal, nunca como `root`.

### 3. Configurar credenciales privadas e integrantes

Clona el repositorio (o extrae el ZIP) y entra a la carpeta raíz desde **Bash en Ubuntu (WSL2)**:

```bash
git clone https://github.com/juanjosequevedo/laboratorio-contenedores-wsl2.git
cd laboratorio-contenedores-wsl2
```

Genera el archivo privado `.env` con contraseñas aleatorias de 48 caracteres hexadecimales (si `.env` ya existe, el script lo respeta):

```bash
bash scripts/configurar.sh
```

Edita `web/equipo.json` para registrar los nombres de los integrantes del grupo en el arreglo `"integrantes"` y valida la sintaxis de `docker-compose.yml`:

```bash
sudo docker compose config --quiet
sudo docker compose config --services
```

### 4. Construir e iniciar los cinco contenedores

Construye las imágenes locales (`api` y `jupyter`), descarga las oficiales (`nginx`, `postgres`, `pgadmin4`) y levanta el entorno en segundo plano:

```bash
sudo docker compose up -d --build
sudo docker compose ps
```

### 5. Verificar el panel web, la API, pgAdmin y JupyterLab

1. **Panel de monitoreo (Nginx + API):** abre `http://localhost:8080` en tu navegador de Windows. Espera 5 segundos para la primera muestra, alterna entre **CPU**, **Memoria** y **Disco**, y comprueba desde Ubuntu los endpoints JSON:

   ```bash
   curl -fsS http://localhost:8080/api/salud
   curl -fsS http://localhost:8080/api/metricas
   ```

   - `/api/salud` responde `{"estado":"ok","base":"laboratorio","nodo":"<id-contenedor>"}`.
   - `/api/metricas` responde `{"intervaloSegundos":5,"muestras":[{"instante":"...","cpu":...,"memoria":...,"disco":...}]}`.

2. **PostgreSQL y pgAdmin 4:** consulta en ` .env` los valores generados (`cat .env` en privado). Abre `http://localhost:5050`, inicia sesión con `PGADMIN_DEFAULT_EMAIL` y `PGADMIN_DEFAULT_PASSWORD`, despliega **Laboratorio → Laboratorio WSL2** e introduce el valor de `POSTGRES_PASSWORD` para el usuario `administrador` (host interno `db`, puerto `5432`, base `laboratorio`). También puedes verificar desde la terminal:

   ```bash
   sudo docker compose exec db psql -U administrador -d laboratorio \
     -c "SELECT instante, cpu, memoria, disco FROM muestras ORDER BY instante DESC LIMIT 3;"
   ```

3. **JupyterLab:** abre `http://localhost:8888/lab`, ingresa el valor de `JUPYTER_TOKEN` de tu `.env`, abre `recursos.ipynb` y ejecuta la celda con **Shift + Enter** para leer `http://api:3000/api/metricas` desde Python.

---

## Comandos utilizados para administrar el entorno

Ejecuta estos comandos en **Bash (Ubuntu WSL2)** desde la carpeta raíz del proyecto:

```bash
# Levantar el motor Docker si estaba detenido en WSL2
sudo systemctl start docker

# Listar contenedores en ejecución y sus puertos publicados
sudo docker ps

# Consultar las últimas 20 líneas de registro del contenedor de la API
sudo docker logs --tail 20 "$(sudo docker compose ps -q api)"

# Abrir una shell interactiva dentro del contenedor de la API y validar DNS/disco
sudo docker exec -it "$(sudo docker compose ps -q api)" sh
# Dentro del contenedor: id && df -h / && getent hosts db && exit

# Inspeccionar estado interno, redes bridge, volúmenes persistentes y uso de recursos
sudo docker inspect --format '{{.State.Status}}' "$(sudo docker compose ps -q api)"
sudo docker network ls
sudo docker volume ls
sudo docker stats --no-stream

# Reiniciar un servicio específico y comprobar su recuperación tras el proxy
sudo docker compose restart api
curl --retry 8 --retry-all-errors -fsS http://localhost:8080/api/salud

# Detener los contenedores conservando los volúmenes de datos y volver a levantarlos
sudo docker compose down
sudo docker compose up -d

# Tareas básicas de administración Linux en Ubuntu WSL2
uname -r && free -h && df -h /
```

> **Buenas prácticas aplicadas:** credenciales fuera de Git mediante `.gitignore` y permisos `0600` (`umask 077`); publicación de puertos restringida a `127.0.0.1`; ejecución sin privilegios (`USER node` y `USER estudiante`); rol SQL `monitor` con permisos mínimos; verificaciones de salud (`healthcheck`) antes de enrutar tráfico; y precaución de no usar `docker compose down -v` salvo que se desee borrar deliberadamente la base de datos.

---

## Evidencias de funcionamiento

### 1. Estado de los cinco servicios en Ubuntu WSL2
![Estado de los cinco servicios](docs/evidencias/servicios.png)

### 2. Cuaderno de Python ejecutado en JupyterLab
![Cuaderno ejecutado desde JupyterLab](docs/evidencias/cuaderno.png)

### 3. Servidor PostgreSQL conectado en pgAdmin 4
![Servidor PostgreSQL conectado desde pgAdmin](docs/evidencias/pgadmin.png)

---

## Publicación en GitHub

- **Rama `main`:** contiene el entorno Docker completo, código fuente, `.env.example`, `README.md`, `docs/Guia-de-laboratorio.pdf` y capturas en `docs/evidencias/`. Antes de cada commit verifica con `git check-ignore .env` que el archivo `.env` privado permanezca excluido.
- **Rama `gh-pages`:** publica únicamente los archivos estáticos del panel (`index.html` en `data-modo="captura"`, `estilo.css`, `panel.js`, `equipo.json`, `metricas.json` y `.nojekyll`) en `https://juanjosequevedo.github.io/laboratorio-contenedores-wsl2/`, diferenciando visualmente la captura histórica del monitoreo en vivo en Docker.
