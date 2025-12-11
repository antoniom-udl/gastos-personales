const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcrypt");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = 3000;

// Conexión a la BD (asegúrate de que gastos.db está junto a server.js)
const db = new sqlite3.Database("./gastos.db");

// Middlewares
app.use(cors());
app.use(express.json());

// Servir archivos estáticos (frontend) desde /public
app.use(express.static(path.join(__dirname, "public")));

// Crear tablas por si acaso (no pasa nada si ya existen)
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS movimientos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      tipo TEXT NOT NULL,
      monto REAL NOT NULL,
      categoria TEXT,
      descripcion TEXT,
      fecha TEXT,
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    )
  `);

  // Tabla de presupuestos
  db.run(`
    CREATE TABLE IF NOT EXISTS presupuestos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      categoria TEXT NOT NULL,
      monto_mensual REAL NOT NULL,
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    )
  `);

  // Tabla de metas de ahorro
  db.run(`
    CREATE TABLE IF NOT EXISTS metas_ahorro (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario_id INTEGER NOT NULL,
      nombre TEXT NOT NULL,
      objetivo REAL NOT NULL,
      acumulado REAL NOT NULL DEFAULT 0,
      fecha_objetivo TEXT,
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    )
  `);
});

// ---------- RUTAS DE AUTENTICACIÓN ----------

// Registro
app.post("/api/register", async (req, res) => {
  const { nombre, email, password } = req.body;

  if (!nombre || !email || !password) {
    return res.status(400).json({ ok: false, error: "Faltan datos" });
  }

  db.get(
    "SELECT id FROM usuarios WHERE email = ?",
    [email],
    async (err, row) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ ok: false, error: "Error en servidor" });
      }

      if (row) {
        return res
          .status(400)
          .json({ ok: false, error: "El correo ya está registrado" });
      }

      try {
        const hash = await bcrypt.hash(password, 10);
        db.run(
          "INSERT INTO usuarios (nombre, email, password_hash) VALUES (?, ?, ?)",
          [nombre, email, hash],
          function (err) {
            if (err) {
              console.error(err);
              return res
                .status(500)
                .json({ ok: false, error: "Error al registrar" });
            }
            return res.json({ ok: true, userId: this.lastID });
          }
        );
      } catch (e) {
        console.error(e);
        return res
          .status(500)
          .json({ ok: false, error: "Error al procesar contraseña" });
      }
    }
  );
});

// Login
app.post("/api/login", (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ ok: false, error: "Faltan datos" });
  }

  db.get(
    "SELECT * FROM usuarios WHERE email = ?",
    [email],
    async (err, user) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ ok: false, error: "Error en servidor" });
      }

      if (!user) {
        return res
          .status(400)
          .json({ ok: false, error: "Correo o contraseña incorrectos" });
      }

      const match = await bcrypt.compare(password, user.password_hash);
      if (!match) {
        return res
          .status(400)
          .json({ ok: false, error: "Correo o contraseña incorrectos" });
      }

      return res.json({
        ok: true,
        userId: user.id,
        nombre: user.nombre,
      });
    }
  );
});

// ---------- RUTAS DE MOVIMIENTOS ----------

// Obtener movimientos de un usuario
app.get("/api/movements", (req, res) => {
  const userId = req.query.userId;

  if (!userId) {
    return res.status(400).json({ ok: false, error: "Falta userId" });
  }

  db.all(
    "SELECT * FROM movimientos WHERE usuario_id = ? ORDER BY id DESC",
    [userId],
    (err, rows) => {
      if (err) {
        console.error(err);
        return res
          .status(500)
          .json({ ok: false, error: "Error al leer datos" });
      }
      return res.json({ ok: true, movements: rows });
    }
  );
});

// Crear movimiento
app.post("/api/movements", (req, res) => {
  const { userId, type, amount, category, description, date } = req.body;

  if (!userId || !type || !amount || amount <= 0) {
    return res.status(400).json({ ok: false, error: "Datos inválidos" });
  }

  db.run(
    `
    INSERT INTO movimientos (usuario_id, tipo, monto, categoria, descripcion, fecha)
    VALUES (?, ?, ?, ?, ?, ?)
  `,
    [userId, type, amount, category || null, description || null, date || null],
    function (err) {
      if (err) {
        console.error(err);
        return res.status(500).json({ ok: false, error: "Error al guardar" });
      }

      return res.json({
        ok: true,
        movement: {
          id: this.lastID,
          usuario_id: userId,
          tipo: type,
          monto: amount,
          categoria: category || null,
          descripcion: description || null,
          fecha: date || null,
        },
      });
    }
  );
});

// Eliminar movimiento
app.delete("/api/movements/:id", (req, res) => {
  const id = req.params.id;
  const userId = req.query.userId;

  if (!userId) {
    return res.status(400).json({ ok: false, error: "Falta userId" });
  }

  db.run(
    "DELETE FROM movimientos WHERE id = ? AND usuario_id = ?",
    [id, userId],
    function (err) {
      if (err) {
        console.error(err);
        return res.status(500).json({ ok: false, error: "Error al borrar" });
      }

      if (this.changes === 0) {
        return res
          .status(404)
          .json({ ok: false, error: "Movimiento no encontrado" });
      }

      return res.json({ ok: true });
    }
  );
});

// ---------- RUTAS DE PRESUPUESTOS ----------

// Obtener presupuestos de un usuario
app.get("/api/presupuestos", (req, res) => {
  const userId = req.query.userId;

  if (!userId) {
    return res.status(400).json({ ok: false, error: "Falta userId" });
  }

  db.all(
    `
    SELECT
      id,
      usuario_id AS userId,
      categoria AS category,
      monto_mensual AS monthlyAmount
    FROM presupuestos
    WHERE usuario_id = ?
    ORDER BY categoria ASC
  `,
    [userId],
    (err, rows) => {
      if (err) {
        console.error(err);
        return res
          .status(500)
          .json({ ok: false, error: "Error al leer presupuestos" });
      }
      return res.json({ ok: true, budgets: rows });
    }
  );
});

// Crear presupuesto
app.post("/api/presupuestos", (req, res) => {
  const { userId, category, monthlyAmount } = req.body;

  if (!userId || !category || !monthlyAmount || monthlyAmount <= 0) {
    return res.status(400).json({ ok: false, error: "Datos inválidos" });
  }

  db.run(
    `
    INSERT INTO presupuestos (usuario_id, categoria, monto_mensual)
    VALUES (?, ?, ?)
  `,
    [userId, category, monthlyAmount],
    function (err) {
      if (err) {
        console.error(err);
        return res
          .status(500)
          .json({ ok: false, error: "Error al guardar presupuesto" });
      }

      return res.json({
        ok: true,
        budget: {
          id: this.lastID,
          userId,
          category,
          monthlyAmount,
        },
      });
    }
  );
});

// Eliminar presupuesto
app.delete("/api/presupuestos/:id", (req, res) => {
  const id = req.params.id;
  const userId = req.query.userId;

  if (!userId) {
    return res.status(400).json({ ok: false, error: "Falta userId" });
  }

  db.run(
    "DELETE FROM presupuestos WHERE id = ? AND usuario_id = ?",
    [id, userId],
    function (err) {
      if (err) {
        console.error(err);
        return res
          .status(500)
          .json({ ok: false, error: "Error al borrar presupuesto" });
      }

      if (this.changes === 0) {
        return res
          .status(404)
          .json({ ok: false, error: "Presupuesto no encontrado" });
      }

      return res.json({ ok: true });
    }
  );
});

// ---------- RUTAS DE METAS DE AHORRO ----------

// Obtener metas de un usuario
app.get("/api/metas", (req, res) => {
  const userId = req.query.userId;

  if (!userId) {
    return res.status(400).json({ ok: false, error: "Falta userId" });
  }

  db.all(
    `
    SELECT
      id,
      usuario_id,
      nombre,
      objetivo,
      acumulado,
      fecha_objetivo
    FROM metas_ahorro
    WHERE usuario_id = ?
    ORDER BY
      fecha_objetivo IS NULL,
      fecha_objetivo ASC,
      id ASC
  `,
    [userId],
    (err, rows) => {
      if (err) {
        console.error(err);
        return res
          .status(500)
          .json({ ok: false, error: "Error al leer metas" });
      }

      return res.json({
        ok: true,
        metas: rows.map((row) => ({
          id: row.id,
          userId: row.usuario_id,
          name: row.nombre,
          targetAmount: row.objetivo,
          savedAmount: row.acumulado,
          targetDate: row.fecha_objetivo,
        })),
      });
    }
  );
});

// Crear nueva meta
app.post("/api/metas", (req, res) => {
  const { userId, name, targetAmount, savedAmount, targetDate } = req.body;

  if (!userId || !name || !targetAmount || targetAmount <= 0) {
    return res
      .status(400)
      .json({ ok: false, error: "Datos inválidos para la meta" });
  }

  const initialSaved =
    savedAmount != null && savedAmount >= 0 ? savedAmount : 0;
  const dateValue = targetDate || null;

  db.run(
    `
    INSERT INTO metas_ahorro (usuario_id, nombre, objetivo, acumulado, fecha_objetivo)
    VALUES (?, ?, ?, ?, ?)
  `,
    [userId, name, targetAmount, initialSaved, dateValue],
    function (err) {
      if (err) {
        console.error(err);
        return res
          .status(500)
          .json({ ok: false, error: "Error al crear meta" });
      }

      return res.json({
        ok: true,
        goal: {
          id: this.lastID,
          userId,
          name,
          targetAmount,
          savedAmount: initialSaved,
          targetDate: dateValue,
        },
      });
    }
  );
});

// Actualizar monto ahorrado de una meta
app.put("/api/metas/:id", (req, res) => {
  const id = req.params.id;
  const { userId, savedAmount } = req.body;

  if (!userId) {
    return res.status(400).json({ ok: false, error: "Falta userId" });
  }
  if (savedAmount == null || savedAmount < 0) {
    return res
      .status(400)
      .json({ ok: false, error: "Monto ahorrado inválido" });
  }

  db.run(
    `
    UPDATE metas_ahorro
    SET acumulado = ?
    WHERE id = ? AND usuario_id = ?
  `,
    [savedAmount, id, userId],
    function (err) {
      if (err) {
        console.error(err);
        return res
          .status(500)
          .json({ ok: false, error: "Error al actualizar meta" });
      }

      if (this.changes === 0) {
        return res
          .status(404)
          .json({ ok: false, error: "Meta no encontrada" });
      }

      return res.json({ ok: true });
    }
  );
});

// Eliminar meta
app.delete("/api/metas/:id", (req, res) => {
  const id = req.params.id;
  const userId = req.query.userId;

  if (!userId) {
    return res.status(400).json({ ok: false, error: "Falta userId" });
  }

  db.run(
    "DELETE FROM metas_ahorro WHERE id = ? AND usuario_id = ?",
    [id, userId],
    function (err) {
      if (err) {
        console.error(err);
        return res
          .status(500)
          .json({ ok: false, error: "Error al borrar meta" });
      }

      if (this.changes === 0) {
        return res.status(404).json({ ok: false, error: "Meta no encontrada" });
      }

      return res.json({ ok: true });
    }
  );
});

// ---------- INICIAR SERVIDOR ----------
app.listen(PORT, () => {
  console.log(`Servidor escuchando en http://localhost:${PORT}`);
});
