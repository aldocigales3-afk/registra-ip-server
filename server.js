const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json());

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Simulación educativa de similitud de textos.
// No es un algoritmo profesional de detección de plagio.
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

// Crear carpetas necesarias
const carpetaUploads = path.join(__dirname, "uploads");
const carpetaObras = path.join(__dirname, "data", "obras");

fs.mkdirSync(carpetaUploads, { recursive: true });
fs.mkdirSync(carpetaObras, { recursive: true });

// Configuración de Multer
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

// Registrar una obra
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

const folio = "OBRA-0400-" + String(siguienteNumero).padStart(3, "0");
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
    fs.writeFileSync(rutaJSON, JSON.stringify(obra, null, 2));

    res.status(201).json({
      mensaje: "Obra registrada correctamente.",
      obra
    });

  } catch (error) {
    res.status(500).json({
      mensaje: "Error al registrar la obra."
    });
  }
});

// Consultar todas las obras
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
    res.status(500).json({
      mensaje: "Error al consultar las obras."
    });
  }
});

// Consultar las 3 obras más similares a una obra específica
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

// Ruta de prueba
app.get("/", (req, res) => {
  res.send("Servidor REGISTRA-IP funcionando correctamente");
});

// Iniciar servidor
app.listen(PORT, () => {
  console.log("Servidor funcionando en http://localhost:4000");
});