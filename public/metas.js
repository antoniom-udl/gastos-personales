const API_URL = "http://localhost:3000/api";

let currentUserId = null;
let currentUserName = "";
let goals = [];

// --------- SESIÓN ---------
function checkSession() {
  const saved = localStorage.getItem("gastosUser");
  if (!saved) {
    window.location.href = "index.html";
    return;
  }
  try {
    const obj = JSON.parse(saved);
    if (!obj.userId) {
      window.location.href = "index.html";
      return;
    }
    currentUserId = obj.userId;
    currentUserName = obj.nombre || "";

    const userLabel = document.getElementById("goals-user");
    if (userLabel) {
      userLabel.textContent = `Hola, ${currentUserName}`;
    }
  } catch (e) {
    console.error(e);
    window.location.href = "index.html";
  }
}

// --------- UTILIDADES ---------
function formatDateHuman(dateStr) {
  if (!dateStr) return "-";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

function buildSuggestion(targetAmount, savedAmount, targetDate) {
  const remaining = targetAmount - savedAmount;

  if (remaining <= 0) {
    return "¡Meta alcanzada o superada! 🎉";
  }

  if (!targetDate) {
    return `Te faltan $${remaining.toFixed(
      2
    )} para alcanzar esta meta. Define una fecha objetivo para un mejor plan.`;
  }

  const today = new Date();
  const todayMid = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  const end = new Date(targetDate);
  const endMid = new Date(end.getFullYear(), end.getMonth(), end.getDate());

  const msDiff = endMid.getTime() - todayMid.getTime();
  const daysLeft = Math.ceil(msDiff / (1000 * 60 * 60 * 24));

  if (daysLeft <= 0) {
    return `Te faltan $${remaining.toFixed(
      2
    )} y la fecha objetivo ya pasó. Revisa tu meta o define una nueva fecha.`;
  }

  const perDay = remaining / daysLeft;
  return `Te faltan $${remaining.toFixed(
    2
  )}. Ahorrando ~$${perDay.toFixed(
    2
  )} por día llegarás para la fecha objetivo.`;
}

// --------- CARGAR METAS ---------
async function loadGoals() {
  if (!currentUserId) return;
  try {
    const res = await fetch(
      `${API_URL}/metas?userId=${encodeURIComponent(currentUserId)}`
    );
    const data = await res.json();
    if (!data.ok) {
      console.error(data.error);
      return;
    }
    goals = data.metas || [];
    renderGoals();
  } catch (err) {
    console.error(err);
  }
}

// --------- RENDER ---------
function renderGoals() {
  const tbody = document.getElementById("goals-table-body");
  const emptyMsg = document.getElementById("goals-empty");

  if (!tbody) return;

  tbody.innerHTML = "";

  if (!goals.length) {
    if (emptyMsg) emptyMsg.style.display = "block";
    return;
  } else {
    if (emptyMsg) emptyMsg.style.display = "none";
  }

  goals.forEach((goal) => {
    const tr = document.createElement("tr");
    const id = goal.id;
    const name = goal.name || "";
    const targetAmount = Number(goal.targetAmount) || 0;
    const savedAmount = Number(goal.savedAmount) || 0;
    const targetDate = goal.targetDate || null;

    let progress = 0;
    if (targetAmount > 0) {
      progress = (savedAmount / targetAmount) * 100;
    }
    const progressClamped = Math.min(Math.max(progress, 0), 999);

    let statusClass = "budget-progress-fill--ok";
    if (progressClamped >= 70 && progressClamped < 100) {
      statusClass = "budget-progress-fill--warning";
    } else if (progressClamped >= 100) {
      statusClass = "budget-progress-fill--ok";
    }

    const progressText =
      targetAmount > 0 ? `${progressClamped.toFixed(0)}%` : "-";

    const suggestion = buildSuggestion(
      targetAmount,
      savedAmount,
      targetDate
    );

    tr.innerHTML = `
      <td>${name}</td>
      <td>$${targetAmount.toFixed(2)}</td>
      <td>$${savedAmount.toFixed(2)}</td>
      <td>
        <div class="budget-progress">
          <div class="budget-progress-bar">
            <div
              class="budget-progress-fill ${statusClass}"
              style="width: ${Math.min(progressClamped, 100)}%;"
            ></div>
          </div>
          <span class="budget-progress-text">${progressText}</span>
        </div>
      </td>
      <td>${formatDateHuman(targetDate)}</td>
      <td style="max-width: 260px; font-size: 0.8rem;">
        ${suggestion}
      </td>
      <td class="goal-actions">
        <button
          class="secondary-btn goal-update-btn"
          data-id="${id}"
        >
          Actualizar
        </button>
        <button
          class="delete-btn goal-delete-btn"
          data-id="${id}"
        >
          Eliminar
        </button>
      </td>
    `;

    tbody.appendChild(tr);
  });

  // Eventos botones
  document.querySelectorAll(".goal-update-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-id");
      updateGoalSavedAmount(id);
    });
  });

  document.querySelectorAll(".goal-delete-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-id");
      deleteGoal(id);
    });
  });
}

// --------- CREAR / ACTUALIZAR / ELIMINAR ---------
async function deleteGoal(id) {
  if (!currentUserId) return;
  const confirmDelete = confirm(
    "¿Eliminar esta meta? Esta acción no se puede deshacer."
  );
  if (!confirmDelete) return;

  try {
    const res = await fetch(
      `${API_URL}/metas/${encodeURIComponent(
        id
      )}?userId=${encodeURIComponent(currentUserId)}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!data.ok) {
      alert(data.error || "No se pudo eliminar la meta");
      return;
    }
    goals = goals.filter((g) => g.id !== Number(id));
    renderGoals();
  } catch (err) {
    console.error(err);
    alert("Error de conexión");
  }
}

async function updateGoalSavedAmount(id) {
  if (!currentUserId) return;
  const goal = goals.find((g) => g.id === Number(id));
  if (!goal) return;

  const current = Number(goal.savedAmount) || 0;
  const input = prompt(
    "Nuevo monto ahorrado para esta meta:",
    current.toFixed(2)
  );
  if (input === null) return;

  const newSaved = Number(input);
  if (Number.isNaN(newSaved) || newSaved < 0) {
    alert("Monto ahorrado inválido.");
    return;
  }

  try {
    const res = await fetch(
      `${API_URL}/metas/${encodeURIComponent(id)}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: currentUserId,
          savedAmount: newSaved,
        }),
      }
    );
    const data = await res.json();
    if (!data.ok) {
      alert(data.error || "No se pudo actualizar la meta");
      return;
    }
    goal.savedAmount = newSaved;
    renderGoals();
  } catch (err) {
    console.error(err);
    alert("Error de conexión");
  }
}

function setupForm() {
  const form = document.getElementById("goal-form");
  const message = document.getElementById("goal-message");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (message) {
      message.textContent = "";
      message.style.color = "#fca5a5";
    }

    const nameInput = document.getElementById("goal-name");
    const targetInput = document.getElementById("goal-target");
    const savedInput = document.getElementById("goal-saved");
    const dateInput = document.getElementById("goal-date");

    const name = nameInput.value.trim();
    const targetAmount = Number(targetInput.value);
    const savedAmount = savedInput.value
      ? Number(savedInput.value)
      : 0;
    const targetDate = dateInput.value || null;

    if (!name || !targetAmount || targetAmount <= 0) {
      if (message) {
        message.textContent =
          "Ingresa un nombre de meta y un objetivo válido.";
      }
      return;
    }
    if (savedAmount < 0) {
      if (message) {
        message.textContent = "El monto ahorrado no puede ser negativo.";
      }
      return;
    }

    try {
      const res = await fetch(`${API_URL}/metas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: currentUserId,
          name,
          targetAmount,
          savedAmount,
          targetDate,
        }),
      });
      const data = await res.json();

      if (!data.ok) {
        if (message) {
          message.textContent = data.error || "Error al guardar meta";
        }
        return;
      }

      goals.push(data.goal);
      if (message) {
        message.textContent = "Meta guardada correctamente.";
        message.style.color = "#4ade80";
      }
      form.reset();
      renderGoals();
    } catch (err) {
      console.error(err);
      if (message) {
        message.textContent = "Error de conexión";
      }
    }
  });
}

// --------- INICIO ---------
window.addEventListener("DOMContentLoaded", () => {
  checkSession();
  setupForm();
  loadGoals();
});
