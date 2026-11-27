# Laboratorio de sistemas operativos con Docker

Entorno de desarrollo para Ingeniería de Sistemas, Universidad del Valle, Sede Tuluá. Nginx sirve un monitor de recursos que toma una muestra cada cinco segundos. Express calcula uso de CPU, memoria y disco, y guarda las lecturas en PostgreSQL durante 24 horas. pgAdmin 4 permite consultar las tablas y JupyterLab incluye un cuaderno que analiza la última muestra.

**[Guía de instalación, verificación y entrega (PDF)](docs/Guia-de-laboratorio.pdf)**

![Monitor de recursos con lecturas reales](docs/evidencias/panel.png)

## Arquitectura

```text
Windows · navegador
  ├─ localhost:8080 → web (Nginx) → api:3000 (Express) → db:5432 (PostgreSQL)
  ├─ localhost:5050 → pgadmin ─────────────────────────→ db:5432
  └─ localhost:8888 → jupyter (Python) ────────────────→ api:3000
```

Los contenedores comparten la red bridge `laboratorio`. Los puertos de Windows se publican sobre la interfaz de loopback. Los volúmenes `datos`, `preferencias` y `cuadernos` guardan la base, la configuración de pgAdmin y los notebooks. La API usa el rol `monitor`. El rol `administrador` gestiona la base desde pgAdmin o psql.

La CPU se calcula por diferencia de contadores de `/proc/stat`. La memoria se calcula como `100 × (MemTotal − MemAvailable) / MemTotal`. Ambas métricas corresponden al Linux visible desde la API en WSL2. El disco se mide en la raíz del contenedor, mediante `statfs('/')`. La gráfica permite explorar hasta 60 lecturas. Las consultas SQL dan acceso a las últimas 24 horas.

## Requisitos e instalación

Se necesitan Windows con WSL2 y virtualización habilitada, Ubuntu con systemd, acceso a Internet para la primera construcción y una cuenta de usuario con sudo. Para publicar se requiere acceso a un repositorio de GitHub.

1. En PowerShell, comprueba si Ubuntu aparece con versión 2. Si falta, instala Ubuntu como administrador, reinicia si Windows lo solicita y crea tu usuario Linux.

   ```powershell
   wsl --list --verbose
   # Solo para una instalación nueva
   wsl --install -d Ubuntu
   ```

2. En Ubuntu, instala el motor y las herramientas desde los repositorios de la distribución. Inicia Docker y comprueba que responden cliente, servidor y Compose.

   ```bash
   sudo apt update
   sudo apt install -y docker.io docker-compose-v2 docker-buildx git openssl curl
   sudo systemctl enable --now docker
   sudo docker version
   sudo docker compose version
   git --version
   ```

3. Extrae el ZIP o clona el repositorio. En Ubuntu, abre la carpeta que contiene `docker-compose.yml`. El script genera un archivo `.env` privado a partir de `.env.example` y conserva uno preexistente. Completa la lista de nombres en [web/equipo.json](web/equipo.json).

   ```bash
   bash scripts/configurar.sh
   sudo docker compose config --quiet
   sudo docker compose up -d --build
   sudo docker compose ps
   ```

4. Abre el [monitor](http://localhost:8080). Verifica la API y el historial desde la terminal. La primera muestra tarda unos cinco segundos.

   ```bash
   curl -fsS http://localhost:8080/api/salud
   curl -fsS http://localhost:8080/api/metricas
   ```

   La ruta de salud devuelve `{"estado":"ok","base":"laboratorio","nodo":"<id>"}`. La ruta de métricas devuelve una lista ordenada con `instante`, `cpu`, `memoria` y `disco`.

## Administración y análisis

- **pgAdmin 4.** Abre [localhost:5050](http://localhost:5050) e ingresa con `PGADMIN_DEFAULT_EMAIL` y `PGADMIN_DEFAULT_PASSWORD` de tu `.env`. Selecciona **Laboratorio → Laboratorio WSL2**. Usa `POSTGRES_PASSWORD` para el usuario `administrador`. La conexión registrada usa host `db`, puerto `5432` y base `laboratorio`.
- **JupyterLab.** Abre [localhost:8888/lab](http://localhost:8888/lab) e introduce `JUPYTER_TOKEN` cuando se solicite. Abre `recursos.ipynb` y ejecuta su celda con **Shift + Enter**. El código consulta la API desde la red interna.
- **Configuración local.** Los valores `WEB_PORT`, `PGADMIN_PORT` y `JUPYTER_PORT` permiten cambiar los puertos de Windows. Aplica los cambios con `sudo docker compose up -d`. Las claves de una base o cuenta de pgAdmin ya inicializada se modifican también en el propio servicio.

Para contrastar las tarjetas con la base de datos, ejecuta dentro de Ubuntu:

```bash
sudo docker compose exec db psql -U administrador -d laboratorio \
  -c "SELECT instante, cpu, memoria, disco FROM muestras ORDER BY instante DESC LIMIT 3;"
```

Para revisar procesos, registros, red y volúmenes, usa estos comandos desde la raíz del proyecto:

```bash
sudo docker ps
sudo docker logs --tail 20 "$(sudo docker compose ps -q api)"
sudo docker exec -it "$(sudo docker compose ps -q api)" sh
# Dentro del contenedor, escribe exit para volver a Ubuntu.
sudo docker network ls
sudo docker volume ls
sudo docker stats --no-stream
sudo docker compose restart api
```

Para detener y volver a iniciar conservando los datos:

```bash
sudo docker compose down
sudo docker compose up -d
```

## Evidencias

- [Panel con muestras de CPU, RAM y disco](docs/evidencias/panel.png)
- [Estado de los cinco servicios](docs/evidencias/servicios.png)
- [Cuaderno ejecutado desde JupyterLab](docs/evidencias/cuaderno.png)
- [Servidor PostgreSQL conectado desde pgAdmin](docs/evidencias/pgadmin.png)

## Publicación

El repositorio incluye código, guía, configuración de ejemplo y capturas. `.gitignore` excluye `.env`. Desde una copia descomprimida, sigue la sección **Publicar y documentar** de la guía para inicializar Git, crear el primer commit y subirlo a la cuenta del grupo. El PDF de `docs/` es la guía que se adjunta en la actividad del curso.
