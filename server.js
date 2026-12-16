const express = require("express");
const cors = require("cors");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json());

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

// Ruta de prueba
app.get("/", (req, res) => {
  res.send("Servidor REGISTRA-IP funcionando correctamente");
});

// Iniciar servidor
app.listen(PORT, () => {
  console.log("Servidor funcionando en http://localhost:4000");
});