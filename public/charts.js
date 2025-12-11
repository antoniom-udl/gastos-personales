const API_URL = "http://localhost:3000/api";

let currentUserId = null;
let currentUserName = "";
let allMovements = [];
let chartInstance = null;
let tipo = "gasto"; // "ingreso" o "gasto"

// --------- UTILIDADES ---------
function getTipoFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const value = params.get("tipo");
  if (value === "ingreso" || value === "gasto") return value;
  return "gasto";
}

function parseDateParts(fecha) {
  if (!fecha) return null;
  const parts = fecha.split("-");
  if (parts.length !== 3) return null;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

// --------- SESIÓN ---------
function checkSession() {
  const saved = localStorage.getItem("gastosUser");
  if (!saved) {
    // Si no hay sesión, vuelve al inicio
    window.location.href = "/";
    return;
  }
  try {
    const obj = JSON.parse(saved);
    if (!obj.userId) {
      window.location.href = "/";
      return;
    }
    currentUserId = obj.userId;
    currentUserName = obj.nombre || "";

    const userLabel = document.getElementById("analytics-user");
    if (userLabel) {
      userLabel.textContent = `Hola, ${currentUserName}`;
    }
  } catch (e) {
    console.error(e);
    window.location.href = "/";
  }
}

// --------- CARGA DE MOVIMIENTOS ---------
async function loadMovements() {
  if (!currentUserId) return;
  try {
    const res = await fetch(
      `${API_URL}/movements?userId=${encodeURIComponent(currentUserId)}`
    );
    const data = await res.json();
    if (!data.ok) {
      console.error(data.error);
      return;
    }
    allMovements = data.movements || [];
    populateYearOptions();
    updateChart();
  } catch (err) {
    console.error(err);
  }
}

// --------- FILTROS (MES/AÑO) ---------
function getAvailableYears() {
  const set = new Set();
  allMovements.forEach((mov) => {
    if (mov.tipo !== tipo) return;
    const d = parseDateParts(mov.fecha);
    if (!d) return;
    set.add(d.year);
  });
  return Array.from(set).sort((a, b) => a - b);
}

function populateYearOptions() {
  const yearSelect = document.getElementById("year-select");
  if (!yearSelect) return;
  yearSelect.innerHTML = "";

  const years = getAvailableYears();
  const nowYear = new Date().getFullYear();
  const list = years.length ? years : [nowYear];

  list.forEach((year) => {
    const opt = document.createElement("option");
    opt.value = String(year);
    opt.textContent = String(year);
    yearSelect.appendChild(opt);
  });

  const toSelect = list.includes(nowYear) ? nowYear : list[list.length - 1];
  yearSelect.value = String(toSelect);
}

function getSelectedMonthYear() {
  const monthSel = document.getElementById("month-select");
  const yearSel = document.getElementById("year-select");
  const month = monthSel ? Number(monthSel.value) : new Date().getMonth() + 1;
  const year = yearSel ? Number(yearSel.value) : new Date().getFullYear();
  return { month, year };
}

function initFilters() {
  const monthSelect = document.getElementById("month-select");
  if (monthSelect) {
    const monthNames = [
      "Enero",
      "Febrero",
      "Marzo",
      "Abril",
      "Mayo",
      "Junio",
      "Julio",
      "Agosto",
      "Septiembre",
      "Octubre",
      "Noviembre",
      "Diciembre",
    ];
    monthSelect.innerHTML = "";
    monthNames.forEach((name, index) => {
      const opt = document.createElement("option");
      const monthNumber = index + 1;
      opt.value = String(monthNumber);
      opt.textContent = name;
      monthSelect.appendChild(opt);
    });

    const currentMonth = new Date().getMonth() + 1;
    monthSelect.value = String(currentMonth);
    monthSelect.addEventListener("change", updateChart);
  }

  const yearSelect = document.getElementById("year-select");
  if (yearSelect) {
    yearSelect.addEventListener("change", updateChart);
  }
}

// --------- GRÁFICA ---------
function updateChart() {
  const { month, year } = getSelectedMonthYear();
  const noDataMsg = document.getElementById("no-data-msg");
  const totalMonthElem = document.getElementById("total-month");
  const maxDayElem = document.getElementById("max-day");

  const perDay = {};
  allMovements.forEach((mov) => {
    if (mov.tipo !== tipo) return;
    const d = parseDateParts(mov.fecha);
    if (!d) return;
    if (d.year !== year || d.month !== month) return;
    if (!perDay[d.day]) perDay[d.day] = 0;
    perDay[d.day] += mov.monto;
  });

  const days = Object.keys(perDay)
    .map(Number)
    .sort((a, b) => a - b);

  if (days.length === 0) {
    if (noDataMsg) noDataMsg.style.display = "block";
    if (totalMonthElem) totalMonthElem.textContent = "Total del mes: $0.00";
    if (maxDayElem)
      maxDayElem.textContent = "Sin días destacados en este mes.";

    if (chartInstance) {
      chartInstance.data.labels = [];
      chartInstance.data.datasets[0].data = [];
      chartInstance.update();
    }
    return;
  } else {
    if (noDataMsg) noDataMsg.style.display = "none";
  }

  const data = days.map((day) => perDay[day]);
  const total = data.reduce((sum, v) => sum + v, 0);

  if (totalMonthElem) {
    totalMonthElem.textContent = `Total del mes: $${total.toFixed(2)}`;
  }

  let maxVal = -Infinity;
  let maxDay = null;
  days.forEach((day, idx) => {
    if (data[idx] > maxVal) {
      maxVal = data[idx];
      maxDay = day;
    }
  });

  if (maxDayElem && maxDay !== null) {
    maxDayElem.textContent = `Día con ${
      tipo === "ingreso" ? "mayor ingreso" : "mayor gasto"
    }: ${String(maxDay).padStart(2, "0")} ($${maxVal.toFixed(2)})`;
  }

  const canvas = document.getElementById("movements-chart");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");

  const color =
    tipo === "ingreso"
      ? "rgba(34,197,94,0.85)"
      : "rgba(239,68,68,0.85)";

  if (!chartInstance) {
    Chart.defaults.color = "#e5e7eb";
    Chart.defaults.borderColor = "rgba(55,65,81,0.7)";
    chartInstance = new Chart(ctx, {
      type: "bar",
      data: {
        labels: days.map((day) => String(day)),
        datasets: [
          {
            label: tipo === "ingreso" ? "Ingresos diarios" : "Gastos diarios",
            data,
            backgroundColor: color,
            borderRadius: 6,
            borderSkipped: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const value = ctx.parsed.y || 0;
                return `$${value.toFixed(2)}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: {
              display: false,
            },
          },
          y: {
            beginAtZero: true,
            grid: {
              color: "rgba(31,41,55,0.7)",
            },
            ticks: {
              callback: (value) => `$${value}`,
            },
          },
        },
      },
    });
  } else {
    chartInstance.data.labels = days.map((day) => String(day));
    chartInstance.data.datasets[0].data = data;
    chartInstance.data.datasets[0].label =
      tipo === "ingreso" ? "Ingresos diarios" : "Gastos diarios";
    chartInstance.data.datasets[0].backgroundColor = color;
    chartInstance.update();
  }
}

// --------- TEXTOS Y EVENTOS DE LA PÁGINA ---------
function setupPageText() {
  const titleElem = document.getElementById("analytics-title");
  const captionElem = document.getElementById("analytics-caption");
  const typeBadge = document.getElementById("type-badge");

  if (titleElem) {
    titleElem.textContent =
      tipo === "ingreso" ? "Gráfica de ingresos" : "Gráfica de gastos";
  }
  if (captionElem) {
    captionElem.textContent =
      tipo === "ingreso"
        ? "Visualiza en qué días de cada mes recibes más dinero."
        : "Visualiza en qué días de cada mes gastas más.";
  }
  if (typeBadge) {
    typeBadge.textContent = tipo === "ingreso" ? "Ingresos" : "Gastos";
    typeBadge.className =
      "type-badge " +
      (tipo === "ingreso" ? "type-badge--ingreso" : "type-badge--gasto");
  }
}

// --------- INICIO ---------
window.addEventListener("DOMContentLoaded", () => {
  tipo = getTipoFromUrl();

  

  setupPageText();
  checkSession();
  initFilters();
  loadMovements();
});
