const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json());

const carpetaUploads = path.join(__dirname, "uploads");
const carpetaObras = path.join(__dirname, "data", "obras");
const carpetaCasos = path.join(__dirname, "data", "casos");
const carpetaNotificaciones = path.join(
  __dirname,
  "data",
  "notificaciones"
);

// Crear carpetas necesarias
fs.mkdirSync(carpetaUploads, { recursive: true });
fs.mkdirSync(carpetaObras, { recursive: true });
fs.mkdirSync(carpetaCasos, { recursive: true });
fs.mkdirSync(carpetaNotificaciones, { recursive: true });

app.use("/uploads", express.static(carpetaUploads));

// Simulación educativa de similitud de textos
function compararTextos(a, b) {
  const palabrasA = new Set(
    a.toLowerCase().match(/\b[\p{L}\p{N}]+\b/gu) || []
  );

  const palabrasB = new Set(
    b.toLowerCase().match(/\b[\p{L}\p{N}]+\b/gu) || []
  );

  if (palabrasA.size === 0 && palabrasB.size === 0) {
    return 0;
  }

  const comunes = [...palabrasA].filter(
    (palabra) => palabrasB.has(palabra)
  ).length;

  const total = new Set([...palabrasA, ...palabrasB]).size;

  return Math.round((comunes / total) * 100);
}

// Generar folios de casos
function generarFolioCaso() {
  const archivos = fs.readdirSync(carpetaCasos);

  const numeroMayor = archivos
    .filter(nombre => nombre.endsWith(".json"))
    .map(nombre => {
      const folio = nombre.replace(".json", "");
      const partes = folio.split("-");
      return Number(partes[2]) || 0;
    })
    .reduce((mayor, numero) => Math.max(mayor, numero), 0);

  const siguiente = String(numeroMayor + 1).padStart(3, "0");

  return `CASO-0400-${siguiente}`;
}

// Crear notificaciones
function crearNotificacion(datos) {
  const notificacion = {
    id: Date.now().toString(),
    mensaje: datos.mensaje,
    tipo: datos.tipo,
    correo: datos.correo || null,
    leida: false,
    fecha: new Date().toISOString()
  };

  const ruta = path.join(
    carpetaNotificaciones,
    `${notificacion.id}.json`
  );

  fs.writeFileSync(
    ruta,
    JSON.stringify(notificacion, null, 2),
    "utf8"
  );

  return notificacion;
}

// Configuración de archivos
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, carpetaUploads);
  },
  filename: (req, file, cb) => {
    const nombreSeguro = Date.now() + "-" + file.originalname;
    cb(null, nombreSeguro);
  }
});

const upload = multer({ storage });

// REGISTRAR UNA OBRA
app.post("/obras", upload.single("archivo"), (req, res) => {
  try {
    const { titulo, categoria, descripcion, autor } = req.body;

    if (!req.file || !titulo || !categoria) {
      return res.status(400).json({
        mensaje: "Faltan datos obligatorios o el archivo."
      });
    }

    const archivos = fs.readdirSync(carpetaObras);

    const folios = archivos
      .filter(nombre => nombre.endsWith(".json"))
      .map(nombre => {
        const coincidencia = nombre.match(
          /^OBRA-0400-(\d{3})\.json$/
        );
        return coincidencia ? Number(coincidencia[1]) : 0;
      });

    const siguienteNumero = Math.max(0, ...folios) + 1;

    const folio =
      "OBRA-0400-" + String(siguienteNumero).padStart(3, "0");

    const obra = {
      folio,
      titulo,
      categoria,
      descripcion,
      autor: autor || "Autor no especificado",
      archivo: req.file.filename,
      fecha: new Date().toISOString()
    };

    const rutaJSON = path.join(carpetaObras, folio + ".json");

    fs.writeFileSync(
      rutaJSON,
      JSON.stringify(obra, null, 2)
    );

    res.status(201).json({
      mensaje: "Obra registrada correctamente.",
      obra
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      mensaje: "Error al registrar la obra."
    });
  }
});

// CONSULTAR TODAS LAS OBRAS
app.get("/obras", (req, res) => {
  try {
    const archivos = fs.readdirSync(carpetaObras);

    const obras = archivos
      .filter(nombre => nombre.endsWith(".json"))
      .map(nombre => {
        const contenido = fs.readFileSync(
          path.join(carpetaObras, nombre),
          "utf8"
        );

        return JSON.parse(contenido);
      });

    res.json(obras);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      mensaje: "Error al consultar las obras."
    });
  }
});

// CONSULTAR OBRAS SIMILARES
app.get("/obras/:folio/similares", (req, res) => {
  try {
    const folioBuscado = req.params.folio;
    const archivos = fs.readdirSync(carpetaObras);

    const obras = archivos
      .filter(nombre => nombre.endsWith(".json"))
      .map(nombre => {
        const contenido = fs.readFileSync(
          path.join(carpetaObras, nombre),
          "utf8"
        );

        return JSON.parse(contenido);
      });

    const obraOriginal = obras.find(
      obra => obra.folio === folioBuscado
    );

    if (!obraOriginal) {
      return res.status(404).json({
        mensaje: "No se encontró la obra solicitada."
      });
    }

    const textoOriginal =
      (obraOriginal.titulo || "") + " " +
      (obraOriginal.descripcion || "");

    const similares = obras
      .filter(obra => obra.folio !== folioBuscado)
      .map(obra => {
        const textoComparado =
          (obra.titulo || "") + " " +
          (obra.descripcion || "");

        return {
          ...obra,
          porcentaje: compararTextos(
            textoOriginal,
            textoComparado
          )
        };
      })
      .sort((a, b) => b.porcentaje - a.porcentaje)
      .slice(0, 3);

    // Evitar notificaciones duplicadas
    similares.forEach((obra) => {
      if (obra.porcentaje > 70) {
        const mensaje = `Se detectó ${obra.porcentaje}% de similitud entre ${obraOriginal.folio} y ${obra.folio}.`;
       
        const archivosNotificaciones = fs.readdirSync(
          carpetaNotificaciones
        );

        const yaExiste = archivosNotificaciones.some((nombre) => {
          if (!nombre.endsWith(".json")) return false;

          const ruta = path.join(
            carpetaNotificaciones,
            nombre
          );

          const notificacion = JSON.parse(
            fs.readFileSync(ruta, "utf8")
          );

          return notificacion.mensaje === mensaje;
        });

        if (!yaExiste) {
          crearNotificacion({
            mensaje,
            tipo: "similitud",
            correo: null
          });
        }
      }
    });

    res.json({
      obraOriginal,
      similares
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      mensaje: "Error al comparar las obras."
    });
  }
});

// RUTA DE PRUEBA
app.get("/", (req, res) => {
  res.send("Servidor REGISTRA-IP funcionando correctamente");
});

// CONSULTAR NOTIFICACIONES
app.get("/notificaciones", (req, res) => {
  try {
    const correo = req.query.correo;

    const archivos = fs.readdirSync(carpetaNotificaciones);

    const notificaciones = archivos
      .filter(nombre => nombre.endsWith(".json"))
      .map(nombre => {
        const contenido = fs.readFileSync(
          path.join(carpetaNotificaciones, nombre),
          "utf8"
        );

        return JSON.parse(contenido);
      })
      .filter(n => n.correo === correo || n.correo === null)
      .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

    res.json(notificaciones);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      mensaje: "Error al consultar notificaciones."
    });
  }
});

// MARCAR NOTIFICACIÓN COMO LEÍDA
app.patch("/notificaciones/:id/leida", (req, res) => {
  try {
    const { id } = req.params;

    const rutaArchivo = path.join(
      carpetaNotificaciones,
      `${id}.json`
    );

    if (!fs.existsSync(rutaArchivo)) {
      return res.status(404).json({
        mensaje: "Notificación no encontrada."
      });
    }

    const notificacion = JSON.parse(
      fs.readFileSync(rutaArchivo, "utf8")
    );

    notificacion.leida = true;

    fs.writeFileSync(
      rutaArchivo,
      JSON.stringify(notificacion, null, 2),
      "utf8"
    );

    res.json(notificacion);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      mensaje: "Error al marcar la notificación."
    });
  }
});

// CONSULTAR TODOS LOS CASOS
app.get("/casos", (req, res) => {
  try {
    const archivos = fs.readdirSync(carpetaCasos);

    const casos = archivos
      .filter(nombre => nombre.endsWith(".json"))
      .map(nombre => {
        const contenido = fs.readFileSync(
          path.join(carpetaCasos, nombre),
          "utf8"
        );

        return JSON.parse(contenido);
      });

    res.json(casos);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      mensaje: "Error al consultar los casos."
    });
  }
});

// REGISTRAR UN NUEVO CASO
app.post("/casos", (req, res) => {
  try {
    const {
      folioObraOriginal,
      folioObraSospechosa,
      porcentajeSimilitud
    } = req.body;

    if (
      !folioObraOriginal ||
      !folioObraSospechosa ||
      porcentajeSimilitud === undefined ||
      !Number.isFinite(Number(porcentajeSimilitud))
    ) {
      return res.status(400).json({
        mensaje: "Faltan datos para registrar el caso."
      });
    }

    const folio = generarFolioCaso();
    const fechaActual = new Date().toISOString();

    const nuevoCaso = {
      folio,
      folioObraOriginal,
      folioObraSospechosa,
      porcentajeSimilitud: Number(porcentajeSimilitud),
      estado: "Reportado",
      fechaReporte: fechaActual,
      fechaCambioEstado: fechaActual
    };

    const rutaArchivo = path.join(
      carpetaCasos,
      `${folio}.json`
    );

    fs.writeFileSync(
      rutaArchivo,
      JSON.stringify(nuevoCaso, null, 2),
      "utf8"
    );

    res.status(201).json(nuevoCaso);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      mensaje: "Error al registrar el caso."
    });
  }
});

// ACTUALIZAR ESTADO DE UN CASO
app.patch("/casos/:folio/estado", (req, res) => {
  try {
    const rol = req.headers["x-rol"];

    if (rol !== "Moderador" && rol !== "Administrador") {
      return res.status(403).json({
        mensaje: "No tienes permiso para modificar casos."
      });
    }

    const { folio } = req.params;
    const { estado } = req.body;

    const rutaArchivo = path.join(
      carpetaCasos,
      `${folio}.json`
    );

    if (!fs.existsSync(rutaArchivo)) {
      return res.status(404).json({
        mensaje: "El caso no existe."
      });
    }

    const caso = JSON.parse(
      fs.readFileSync(rutaArchivo, "utf8")
    );

    const transicionesPermitidas = {
      "Reportado": "En revisión",
      "En revisión": "Resuelto"
    };

    if (transicionesPermitidas[caso.estado] !== estado) {
      return res.status(400).json({
        mensaje: "No se permite ese cambio de estado."
      });
    }

    caso.estado = estado;
    caso.fechaCambioEstado = new Date().toISOString();

    fs.writeFileSync(
      rutaArchivo,
      JSON.stringify(caso, null, 2),
      "utf8"
    );

    crearNotificacion({
      mensaje: `El caso ${caso.folio} cambió al estado: ${estado}`,
      tipo: "cambio_estado",
      correo: null
    });

    res.json(caso);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      mensaje: "Error al actualizar el estado del caso."
    });
  }
});

// INICIAR SERVIDOR
const servidor = app.listen(PORT, () => {
  console.log("Servidor funcionando en http://localhost:4000");
});

servidor.on("close", () => {
  console.log("El servidor se ha cerrado.");
});

servidor.on("error", (error) => {
  console.log("Error del servidor:", error);
});