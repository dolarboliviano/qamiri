// ============================================
// QAMIRI — script.js v4
// ============================================

const CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRjpyqbVeTKtMdF4XRPTVGGj4YdrpA4OCDN3SIkg2i3V87YBn4N7lN-Gp1BXx8wzig01LQmghoKfsW-/pub?output=csv";

let historial     = [];
let datosGrafico  = [];
let periodoActivo = "TODO";
let indiceActivo  = null;

// Series visibles
let visible = { tco: true, compra: true, venta: true };

// ============================================
// MENÚ LATERAL
// ============================================
const menuBtn   = document.getElementById("menuBtn");
const sidePanel = document.getElementById("sidePanel");
const overlay   = document.getElementById("overlay");

menuBtn.addEventListener("click", () => {
  sidePanel.classList.toggle("open");
  overlay.classList.toggle("open");
});
overlay.addEventListener("click", () => {
  sidePanel.classList.remove("open");
  overlay.classList.remove("open");
});

// ============================================
// FILTRO DE PERIODOS
// ============================================
function filtrarPorPeriodo(data, periodo) {
  if (periodo === "TODO") return data;
  const diasMap = { "1S": 7, "1M": 30, "3M": 90, "6M": 180 };
  const dias = diasMap[periodo];
  if (!dias) return data;
  const desde = new Date();
  desde.setDate(desde.getDate() - dias);
  return data.filter(d => new Date(d.fecha) >= desde);
}

function renderPeriodoBtns() {
  const periodos = ["1S", "1M", "3M", "6M", "TODO"];
  const wrapper  = document.getElementById("periodoBtns");
  wrapper.innerHTML = "";
  periodos.forEach(p => {
    const btn = document.createElement("button");
    btn.textContent = p;
    btn.className   = "periodo-btn" + (p === periodoActivo ? " active" : "");
    btn.addEventListener("click", () => {
      periodoActivo = p;
      indiceActivo  = null;
      renderPeriodoBtns();
      datosGrafico = filtrarPorPeriodo(historial, periodoActivo);
      dibujarGrafico();
      ocultarTooltip();
    });
    wrapper.appendChild(btn);
  });
}

// ============================================
// BOTONES OCULTAR/MOSTRAR SERIES
// ============================================
function renderSeriesBtns() {
  const wrapper = document.getElementById("seriesBtns");
  if (!wrapper) return;
  wrapper.innerHTML = "";

  const series = [
    { key: "tco",    label: "T/C Oficial", color: "#38BDF8" },
    { key: "compra", label: "Compra",      color: "#22C55E" },
    { key: "venta",  label: "Venta",       color: "#F59E0B" },
  ];

  series.forEach(s => {
    const btn = document.createElement("button");
    btn.className = "serie-btn" + (visible[s.key] ? " active" : " inactive");
    btn.innerHTML = `<span class="serie-dot" style="background:${s.color}"></span>${s.label}`;
    btn.addEventListener("click", () => {
      visible[s.key] = !visible[s.key];
      renderSeriesBtns();
      dibujarGrafico(indiceActivo);
    });
    wrapper.appendChild(btn);
  });
}

// ============================================
// LEER GOOGLE SHEETS CSV
// ============================================
async function fetchData() {
  document.getElementById("time").textContent = "Actualizando...";
  try {
    const res  = await fetch(CSV_URL + "&t=" + Date.now());
    const text = await res.text();
    const rows = text.trim().split("\n").slice(1);

    historial = rows.map(row => {
      const cols = row.split(",");
      return {
        fecha  : cols[0]?.trim().replace(/"/g, "") || "",
        tco    : parseFloat(cols[1]?.trim()) || null,
        compra : parseFloat(cols[2]?.trim()) || null,
        venta  : parseFloat(cols[3]?.trim()) || null,
      };
    }).filter(d => d.fecha !== "");

    if (historial.length === 0) { showError("Sin datos."); return; }

    const ultimoTCO    = [...historial].reverse().find(d => d.tco    !== null);
    const ultimoCompra = [...historial].reverse().find(d => d.compra !== null);
    const ultimoVenta  = [...historial].reverse().find(d => d.venta  !== null);
    const tcoRows      = historial.filter(d => d.tco !== null);
    const anteriorTCO  = tcoRows.length > 1 ? tcoRows[tcoRows.length - 2] : null;

    updateUI(ultimoTCO, ultimoCompra, ultimoVenta, anteriorTCO);
    renderPeriodoBtns();
    renderSeriesBtns();
    renderTabla(historial);

    datosGrafico = filtrarPorPeriodo(historial, periodoActivo);
    dibujarGrafico();
    iniciarEventos();

  } catch (err) {
    showError("Error de conexión.");
    console.error(err);
  }
}

// ============================================
// ACTUALIZAR PANTALLA
// ============================================
function updateUI(ultimoTCO, ultimoCompra, ultimoVenta, anteriorTCO) {
  document.getElementById("tcoVal").textContent =
    ultimoTCO ? ultimoTCO.tco.toFixed(2) : "--";
  document.getElementById("compraVal").textContent =
    ultimoCompra ? ultimoCompra.compra.toFixed(2) : "--";
  document.getElementById("ventaVal").textContent =
    ultimoVenta ? ultimoVenta.venta.toFixed(2) : "--";

  const varEl = document.getElementById("variation");
  if (ultimoTCO && anteriorTCO) {
    const diff = ultimoTCO.tco - anteriorTCO.tco;
    const pct  = ((diff / anteriorTCO.tco) * 100).toFixed(2);
    const sube = diff >= 0;
    varEl.textContent = (sube ? "▲ +" : "▼ ") + pct + "% vs día anterior";
    varEl.className   = "variation " + (sube ? "up" : "down");
  } else {
    varEl.textContent = "— Primer registro";
    varEl.className   = "variation";
  }

  const now = new Date();
  document.getElementById("time").textContent =
    now.toLocaleDateString("es-BO") + " " +
    now.toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" });
}

// ============================================
// TABLA HISTORIAL
// ============================================
function renderTabla(data) {
  const tbody = document.getElementById("tablaBody");
  if (!tbody) return;
  tbody.innerHTML = "";
  [...data].reverse().forEach(d => {
    const p     = d.fecha.split("-");
    const fecha = p.length >= 3 ? p[2] + "/" + p[1] + "/" + p[0] : d.fecha;
    const tr    = document.createElement("tr");
    tr.innerHTML =
      `<td>${fecha}</td>` +
      `<td class="${d.tco    !== null ? 'td-tco'    : 'td-vacio'}">${d.tco    !== null ? d.tco.toFixed(2)    : "—"}</td>` +
      `<td class="${d.compra !== null ? 'td-compra' : 'td-vacio'}">${d.compra !== null ? d.compra.toFixed(2) : "—"}</td>` +
      `<td class="${d.venta  !== null ? 'td-venta'  : 'td-vacio'}">${d.venta  !== null ? d.venta.toFixed(2)  : "—"}</td>`;
    tbody.appendChild(tr);
  });
}

// ============================================
// ESCALAS DEL GRÁFICO
// ============================================
function getEscalas() {
  const canvas = document.getElementById("chart");
  const W      = canvas.offsetWidth;
  const H      = canvas.offsetHeight;
  const PAD    = { top: 18, right: 14, bottom: 28, left: 46 };
  const data   = datosGrafico;

  const todos  = data.flatMap(d => {
    const vals = [];
    if (visible.tco    && d.tco    !== null) vals.push(d.tco);
    if (visible.compra && d.compra !== null) vals.push(d.compra);
    if (visible.venta  && d.venta  !== null) vals.push(d.venta);
    return vals;
  });

  const minVal = todos.length ? Math.min(...todos) - 0.15 : 0;
  const maxVal = todos.length ? Math.max(...todos) + 0.15 : 1;

  const xScale = (i) => PAD.left + (i / (data.length - 1 || 1)) * (W - PAD.left - PAD.right);
  const yScale = (v) => PAD.top  + ((maxVal - v) / (maxVal - minVal)) * (H - PAD.top - PAD.bottom);

  return { canvas, W, H, PAD, minVal, maxVal, xScale, yScale };
}

// ============================================
// DIBUJAR GRÁFICO
// ============================================
function dibujarGrafico(indice = null) {
  const { canvas, W, H, PAD, minVal, maxVal, xScale, yScale } = getEscalas();
  const ctx  = canvas.getContext("2d");
  const data = datosGrafico;
  const dpr  = window.devicePixelRatio || 1;

  canvas.width  = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  // Grilla
  for (let i = 0; i <= 4; i++) {
    const v = minVal + ((maxVal - minVal) / 4) * i;
    const y = yScale(v);
    ctx.strokeStyle = "#1E293B";
    ctx.lineWidth   = 1;
    ctx.beginPath();
    ctx.moveTo(PAD.left, y); ctx.lineTo(W - PAD.right, y);
    ctx.stroke();
    ctx.fillStyle = "#475569";
    ctx.font      = "10px Arial";
    ctx.textAlign = "right";
    ctx.fillText(v.toFixed(2), PAD.left - 5, y + 3);
  }

  // Series
  const series = [
    { campo: "venta",  color: "#F59E0B", grad: "rgba(245,158,11,0.12)" },
    { campo: "compra", color: "#22C55E", grad: "rgba(34,197,94,0.12)"  },
    { campo: "tco",    color: "#38BDF8", grad: "rgba(56,189,248,0.18)" },
  ];

  series.forEach(s => {
    if (!visible[s.campo]) return;

    const puntos = data
      .map((d, i) => ({ x: xScale(i), y: d[s.campo] !== null ? yScale(d[s.campo]) : null }))
      .filter(p => p.y !== null);
    if (puntos.length < 2) return;

    const grad = ctx.createLinearGradient(0, PAD.top, 0, H - PAD.bottom);
    grad.addColorStop(0, s.grad);
    grad.addColorStop(1, "rgba(0,0,0,0)");

    ctx.beginPath();
    ctx.moveTo(puntos[0].x, puntos[0].y);
    puntos.forEach(p => ctx.lineTo(p.x, p.y));
    ctx.lineTo(puntos[puntos.length - 1].x, H - PAD.bottom);
    ctx.lineTo(puntos[0].x, H - PAD.bottom);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.strokeStyle = s.color;
    ctx.lineWidth   = 2;
    ctx.lineJoin    = "round";
    ctx.moveTo(puntos[0].x, puntos[0].y);
    puntos.forEach(p => ctx.lineTo(p.x, p.y));
    ctx.stroke();

    const last = puntos[puntos.length - 1];
    ctx.beginPath();
    ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = s.color;
    ctx.fill();
  });

  // Fechas eje X
  const idxs = [0, Math.floor(data.length / 2), data.length - 1];
  ctx.fillStyle = "#475569";
  ctx.font      = "10px Arial";
  ctx.textAlign = "center";
  idxs.forEach(i => {
    const f = data[i]?.fecha;
    if (f) {
      const p = f.split("-");
      ctx.fillText(p.length >= 3 ? p[1] + "/" + p[2] : f, xScale(i), H - PAD.bottom + 14);
    }
  });

  // Línea vertical + puntos si hay índice activo
  if (indice !== null && data[indice]) {
    const cx = xScale(indice);

    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.lineWidth   = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx, PAD.top); ctx.lineTo(cx, H - PAD.bottom);
    ctx.stroke();
    ctx.setLineDash([]);

    series.forEach(s => {
      if (!visible[s.campo]) return;
      const d = data[indice];
      if (d[s.campo] !== null) {
        ctx.beginPath();
        ctx.arc(cx, yScale(d[s.campo]), 5, 0, Math.PI * 2);
        ctx.fillStyle   = s.color;
        ctx.strokeStyle = "#0B1220";
        ctx.lineWidth   = 2;
        ctx.fill(); ctx.stroke();
      }
    });
  }
}

// ============================================
// TOOLTIP
// ============================================
function formatFecha(fechaStr) {
  const p = fechaStr.split("-");
  return p.length >= 3 ? p[2] + "/" + p[1] + "/" + p[0] : fechaStr;
}

function mostrarTooltip(indice) {
  const tooltip = document.getElementById("chartTooltip");
  const data    = datosGrafico;
  const d       = data[indice];
  if (!d) return;

  const { xScale, W } = getEscalas();
  const cx = xScale(indice);

  // Buscar la fecha real de cada serie (puede estar en otro registro)
  const ultimoTCO    = [...data].slice(0, indice + 1).reverse().find(r => r.tco    !== null);
  const ultimoCompra = [...data].slice(0, indice + 1).reverse().find(r => r.compra !== null);
  const ultimoVenta  = [...data].slice(0, indice + 1).reverse().find(r => r.venta  !== null);

  let html = `<div class="tt-fecha">${formatFecha(d.fecha)}</div>`;

  if (visible.tco && ultimoTCO) {
    html += `<div class="tt-row">
      <span class="tt-dot tco"></span>
      <span class="tt-info">
        <span class="tt-label">T/C Oficial</span>
        <span class="tt-val">${ultimoTCO.tco.toFixed(2)} Bs</span>
        <span class="tt-sub">${formatFecha(ultimoTCO.fecha)}</span>
      </span>
    </div>`;
  }
  if (visible.compra && ultimoCompra) {
    html += `<div class="tt-row">
      <span class="tt-dot compra"></span>
      <span class="tt-info">
        <span class="tt-label">Compra Ref.</span>
        <span class="tt-val">${ultimoCompra.compra.toFixed(2)} Bs</span>
        <span class="tt-sub">${formatFecha(ultimoCompra.fecha)}</span>
      </span>
    </div>`;
  }
  if (visible.venta && ultimoVenta) {
    html += `<div class="tt-row">
      <span class="tt-dot venta"></span>
      <span class="tt-info">
        <span class="tt-label">Venta Ref.</span>
        <span class="tt-val">${ultimoVenta.venta.toFixed(2)} Bs</span>
        <span class="tt-sub">${formatFecha(ultimoVenta.fecha)}</span>
      </span>
    </div>`;
  }

  tooltip.innerHTML = html;

  let left = cx + 12;
  if (left + 175 > W) left = cx - 185;
  tooltip.style.left    = Math.max(0, left) + "px";
  tooltip.style.top     = "8px";
  tooltip.style.display = "block";
}

function ocultarTooltip() {
  document.getElementById("chartTooltip").style.display = "none";
  indiceActivo = null;
  dibujarGrafico();
}

// ============================================
// EVENTOS DEL GRÁFICO — se registran una vez
// ============================================
let eventosRegistrados = false;

function iniciarEventos() {
  if (eventosRegistrados) return;
  eventosRegistrados = true;

  const canvas = document.getElementById("chart");

  function getIndice(clientX) {
    const { xScale } = getEscalas();
    const rect = canvas.getBoundingClientRect();
    const x    = clientX - rect.left;
    let closest = 0, minDist = Infinity;
    datosGrafico.forEach((_, i) => {
      const dist = Math.abs(xScale(i) - x);
      if (dist < minDist) { minDist = dist; closest = i; }
    });
    return closest;
  }

  // Mouse — solo actualiza si cambió de índice (no sigue el mouse libremente)
  canvas.addEventListener("mousemove", e => {
    const i = getIndice(e.clientX);
    if (i === indiceActivo) return; // no redibujar si es el mismo punto
    indiceActivo = i;
    dibujarGrafico(indiceActivo);
    mostrarTooltip(indiceActivo);
  });

  canvas.addEventListener("mouseleave", ocultarTooltip);

  // Touch
  canvas.addEventListener("touchstart", e => {
    e.preventDefault();
    const i = getIndice(e.touches[0].clientX);
    indiceActivo = i;
    dibujarGrafico(indiceActivo);
    mostrarTooltip(indiceActivo);
  }, { passive: false });

  canvas.addEventListener("touchmove", e => {
    e.preventDefault();
    const i = getIndice(e.touches[0].clientX);
    if (i === indiceActivo) return;
    indiceActivo = i;
    dibujarGrafico(indiceActivo);
    mostrarTooltip(indiceActivo);
  }, { passive: false });

  canvas.addEventListener("touchend", () => setTimeout(ocultarTooltip, 2500));
}

// ============================================
// ERROR
// ============================================
function showError(msg) {
  ["tcoVal", "compraVal", "ventaVal"].forEach(id =>
    document.getElementById(id).textContent = "--"
  );
  document.getElementById("time").textContent = msg;
}

// ============================================
// CONVERSOR
// ============================================
document.getElementById("convBtn").addEventListener("click", () => {
  const monto = parseFloat(document.getElementById("convMonto").value);
  const de    = document.getElementById("convDe").value;
  const tipo  = document.getElementById("convTipo").value;
  const res   = document.getElementById("convResult");
  if (isNaN(monto) || monto <= 0) { res.textContent = "Ingresa un monto válido"; return; }
  const idMap = { tco: "tcoVal", compra: "compraVal", venta: "ventaVal" };
  const tasa  = parseFloat(document.getElementById(idMap[tipo]).textContent);
  if (!tasa || isNaN(tasa)) { res.textContent = "Sin datos de tasa aún"; return; }
  res.textContent = de === "usd"
    ? `${monto.toFixed(2)} USD = ${(monto * tasa).toFixed(2)} BOB`
    : `${monto.toFixed(2)} BOB = ${(monto / tasa).toFixed(4)} USD`;
});

// ============================================
// REFRESH + INICIO
// ============================================
document.getElementById("refreshBtn").addEventListener("click", fetchData);
fetchData();
