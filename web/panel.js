const porId = (id) => document.getElementById(id);
const claves = ["cpu", "memoria", "disco"];
const colores = { cpu: "#007e72", memoria: "#477294", disco: "#ae582f" };
const formato = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });
const hora = (fecha) =>
  new Date(fecha).toLocaleTimeString("es-CO", { hour12: false });
let muestras = [],
  serie = "cpu";

function dibujar() {
  const lienzo = porId("trazo"),
    ctx = lienzo.getContext("2d");
  const ancho = lienzo.clientWidth,
    alto = lienzo.clientHeight,
    escala = window.devicePixelRatio || 1;
  lienzo.width = Math.round(ancho * escala);
  lienzo.height = Math.round(alto * escala);
  ctx.scale(escala, escala);
  const izq = 40,
    der = ancho - 8,
    arriba = 12,
    abajo = alto - 12;
  const y = (valor) => abajo - ((abajo - arriba) * valor) / 100;
  ctx.font = "11px monospace";
  for (const valor of [0, 25, 50, 75, 100]) {
    ctx.fillStyle = "#597269";
    ctx.fillText(valor + "%", 0, y(valor) + 4);
    ctx.strokeStyle = "#dee7e1";
    ctx.beginPath();
    ctx.moveTo(izq, y(valor));
    ctx.lineTo(der, y(valor));
    ctx.stroke();
  }
  if (!muestras.length) return;
  const inicio = Date.parse(muestras[0].instante),
    fin = Date.parse(muestras.at(-1).instante);
  const x = (m) =>
    izq +
    ((der - izq) * (Date.parse(m.instante) - inicio)) /
      Math.max(1, fin - inicio);
  ctx.strokeStyle = colores[serie];
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  muestras.forEach((m, i) =>
    i ? ctx.lineTo(x(m), y(m[serie])) : ctx.moveTo(x(m), y(m[serie])),
  );
  ctx.stroke();
  const ultima = muestras.at(-1);
  ctx.fillStyle = colores[serie];
  ctx.beginPath();
  ctx.arc(x(ultima), y(ultima[serie]), 4, 0, 2 * Math.PI);
  ctx.fill();
  lienzo.setAttribute(
    "aria-label",
    serie + ": " + formato.format(ultima[serie]) + " %, última muestra.",
  );
}
for (const boton of document.querySelectorAll("[data-serie]")) {
  boton.addEventListener("click", () => {
    serie = boton.dataset.serie;
    document
      .querySelectorAll("[data-serie]")
      .forEach((b) => b.setAttribute("aria-pressed", String(b === boton)));
    dibujar();
  });
}
async function actualizar() {
  const estado = porId("estado");
  try {
    const res = await fetch("/api/metricas", {
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) throw Error();
    ({ muestras } = await res.json());
    const ultima = muestras.at(-1);
    const antigua = ultima && Date.now() - Date.parse(ultima.instante) > 30000;
    estado.textContent = !ultima
      ? "Esperando muestra"
      : antigua
        ? "Muestreo detenido"
        : "● En vivo";
    estado.dataset.fallo = String(Boolean(antigua));
    claves.forEach(
      (k) =>
        (porId(k).textContent = ultima
          ? formato.format(ultima[k]) + " %"
          : "—"),
    );
    if (ultima)
      porId("intervalo").textContent =
        hora(muestras[0].instante) +
        " — " +
        hora(ultima.instante) +
        " · " +
        muestras.length +
        " muestras";
    dibujar();
  } catch {
    estado.textContent = "Sin conexión";
    estado.dataset.fallo = "true";
  } finally {
    setTimeout(actualizar, 5000);
  }
}
fetch("/equipo.json")
  .then((r) => r.json())
  .then((e) => {
    porId("equipo").textContent =
      e.programa +
      " · " +
      (e.integrantes.join(", ") || "Integrantes pendientes de registrar");
  })
  .catch(() => {
    porId("equipo").textContent = "Información del grupo pendiente.";
  });
new ResizeObserver(dibujar).observe(porId("trazo"));
actualizar();
