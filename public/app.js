const API_URL = "http://localhost:3000/api";

let currentUserId = null;
let currentUserName = "";
let movements = [];

// --------- REFERENCIAS DOM ---------
const authSection = document.getElementById("auth-section");
const appSection = document.getElementById("app-section");
const authMessage = document.getElementById("auth-message");
const userGreeting = document.getElementById("user-greeting");
const logoutBtn = document.getElementById("logout-btn");

const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");
const movementForm = document.getElementById("movement-form");

// Pestañas login / registro
const loginBlock = document.getElementById("login-block");
const registerBlock = document.getElementById("register-block");
const tabLogin = document.getElementById("tab-login");
const tabRegister = document.getElementById("tab-register");

// --------- VISTAS ---------
function showApp() {
  authSection.style.display = "none";
  appSection.style.display = "block";
  userGreeting.textContent = `Hola, ${currentUserName}`;
}

function showAuth() {
  authSection.style.display = "block";
  appSection.style.display = "none";
  authMessage.textContent = "";
}

// --------- PESTAÑAS LOGIN / REGISTRO ---------
function showLoginForm() {
  if (loginBlock && registerBlock) {
    loginBlock.style.display = "block";
    registerBlock.style.display = "none";
  }
  if (tabLogin && tabRegister) {
    tabLogin.classList.add("auth-tab--active");
    tabRegister.classList.remove("auth-tab--active");
  }
}

function showRegisterForm() {
  if (loginBlock && registerBlock) {
    loginBlock.style.display = "none";
    registerBlock.style.display = "block";
  }
  if (tabLogin && tabRegister) {
    tabRegister.classList.add("auth-tab--active");
    tabLogin.classList.remove("auth-tab--active");
  }
}

// --------- SESIÓN ---------
function checkSession() {
  const saved = localStorage.getItem("gastosUser");
  if (!saved) return;
  try {
    const obj = JSON.parse(saved);
    if (obj.userId) {
      currentUserId = obj.userId;
      currentUserName = obj.nombre || "";
      showApp();
      loadMovements();
    }
  } catch (e) {
    console.error(e);
  }
}

logoutBtn.addEventListener("click", () => {
  currentUserId = null;
  currentUserName = "";
  movements = [];
  localStorage.removeItem("gastosUser");
  renderSummary();
  renderTable();
  showAuth();
});

// --------- REGISTRO ---------
registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authMessage.textContent = "";
  authMessage.style.color = "#dc2626";

  const nombre = document.getElementById("reg-name").value.trim();
  const email = document.getElementById("reg-email").value.trim();
  const password = document.getElementById("reg-password").value;

  try {
    const res = await fetch(`${API_URL}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre, email, password }),
    });

    const data = await res.json();
    if (!data.ok) {
      authMessage.textContent = data.error || "Error al registrar";
      return;
    }

    authMessage.style.color = "#16a34a";
    authMessage.textContent = "Registro exitoso, ahora inicia sesión.";
    registerForm.reset();

    // Cambiar automáticamente a la pestaña de login
    showLoginForm();
  } catch (err) {
    console.error(err);
    authMessage.textContent = "Error de conexión";
  }
});

// --------- LOGIN ---------
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authMessage.textContent = "";
  authMessage.style.color = "#dc2626";

  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;

  try {
    const res = await fetch(`${API_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    const data = await res.json();
    if (!data.ok) {
      authMessage.textContent = data.error || "Error al iniciar sesión";
      return;
    }

    currentUserId = data.userId;
    currentUserName = data.nombre;
    localStorage.setItem(
      "gastosUser",
      JSON.stringify({ userId: currentUserId, nombre: currentUserName })
    );

    showApp();
    await loadMovements();
    loginForm.reset();
  } catch (err) {
    console.error(err);
    authMessage.textContent = "Error de conexión";
  }
});

// --------- RENDER RESUMEN Y TABLA ---------
function renderSummary() {
  const totalIngresosElem = document.getElementById("total-ingresos");
  const totalGastosElem = document.getElementById("total-gastos");
  const saldoTotalElem = document.getElementById("saldo-total");

  let totalIngresos = 0;
  let totalGastos = 0;

  movements.forEach((mov) => {
    if (mov.tipo === "ingreso") {
      totalIngresos += mov.monto;
    } else if (mov.tipo === "gasto") {
      totalGastos += mov.monto;
    }
  });

  const saldo = totalIngresos - totalGastos;

  totalIngresosElem.textContent = `$${totalIngresos.toFixed(2)}`;
  totalGastosElem.textContent = `$${totalGastos.toFixed(2)}`;
  saldoTotalElem.textContent = `$${saldo.toFixed(2)}`;
}

function renderTable() {
  const tbody = document.getElementById("movement-table-body");
  tbody.innerHTML = "";

  movements.forEach((mov) => {
    const row = document.createElement("tr");

    const tipo = mov.tipo === "ingreso" ? "Ingreso" : "Gasto";
    const fecha = mov.fecha || "";
    const amountClass =
      mov.tipo === "ingreso" ? "monto-ingreso" : "monto-gasto";

    row.innerHTML = `
      <td>${tipo}</td>
      <td class="${amountClass}">$${mov.monto.toFixed(2)}</td>
      <td>${mov.categoria || "-"}</td>
      <td>${mov.descripcion || "-"}</td>
      <td>${fecha}</td>
      <td>
        <button class="delete-btn" data-id="${mov.id}">Eliminar</button>
      </td>
    `;

    tbody.appendChild(row);
  });

  document.querySelectorAll(".delete-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.getAttribute("data-id");
      await deleteMovement(id);
    });
  });
}

// --------- API MOVIMIENTOS ---------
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
    movements = data.movements || [];
    renderSummary();
    renderTable();
  } catch (err) {
    console.error(err);
  }
}

async function addMovement(type, amount, category, description, date) {
  if (!currentUserId) return;

  try {
    const res = await fetch(`${API_URL}/movements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: currentUserId,
        type,
        amount,
        category,
        description,
        date,
      }),
    });

    const data = await res.json();
    if (!data.ok) {
      alert(data.error || "Error al guardar");
      return;
    }

    movements.unshift(data.movement);
    renderSummary();
    renderTable();
  } catch (err) {
    console.error(err);
    alert("Error de conexión");
  }
}

async function deleteMovement(id) {
  if (!currentUserId) return;

  try {
    const res = await fetch(
      `${API_URL}/movements/${encodeURIComponent(
        id
      )}?userId=${encodeURIComponent(currentUserId)}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!data.ok) {
      alert(data.error || "No se pudo eliminar");
      return;
    }

    movements = movements.filter((m) => m.id !== Number(id));
    renderSummary();
    renderTable();
  } catch (err) {
    console.error(err);
    alert("Error de conexión");
  }
}

// --------- FORMULARIO MOVIMIENTOS ---------
movementForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const type = document.getElementById("type").value;
  const amountInput = document.getElementById("amount");
  const categoryInput = document.getElementById("category");
  const descriptionInput = document.getElementById("description");
  const dateInput = document.getElementById("date");

  const amount = Number(amountInput.value);
  const category = categoryInput.value.trim();
  const description = descriptionInput.value.trim();
  const date = dateInput.value;

  if (!type || !amount || amount <= 0) {
    alert("Por favor, ingresa un tipo y un monto válido.");
    return;
  }

  await addMovement(type, amount, category, description, date);
  movementForm.reset();

  // Volver a poner la fecha de hoy si no se eligió otra
  if (dateInput && !dateInput.value) {
    const today = new Date().toISOString().slice(0, 10);
    dateInput.value = today;
  }
});

// --------- INICIO ---------
window.addEventListener("DOMContentLoaded", () => {
  renderSummary();
  renderTable();

  // Fecha de hoy por defecto
  const dateInput = document.getElementById("date");
  if (dateInput && !dateInput.value) {
    const today = new Date().toISOString().slice(0, 10);
    dateInput.value = today;
  }

  // Configurar pestañas login / registro
  if (typeof tabLogin !== "undefined" && typeof tabRegister !== "undefined") {
    if (tabLogin && tabRegister) {
      tabLogin.addEventListener("click", () => {
        showLoginForm();
        if (authMessage) authMessage.textContent = "";
      });

      tabRegister.addEventListener("click", () => {
        showRegisterForm();
        if (authMessage) authMessage.textContent = "";
      });

      // Mostrar login por defecto
      showLoginForm();
    }
  }

  // 👉 NUEVO: hacer clic en las tarjetas de resumen para ir a analítica
  const ingresosCard = document.querySelector(".summary-card.ingresos");
  const gastosCard = document.querySelector(".summary-card.gastos");

  if (ingresosCard) {
    ingresosCard.style.cursor = "pointer";
    ingresosCard.addEventListener("click", () => {
      // tipo = ingreso
      window.location.href = "analitica.html?tipo=ingreso";
    });
  }

  if (gastosCard) {
    gastosCard.style.cursor = "pointer";
    gastosCard.addEventListener("click", () => {
      // tipo = gasto
      window.location.href = "analitica.html?tipo=gasto";
    });
  }

  checkSession();
});
