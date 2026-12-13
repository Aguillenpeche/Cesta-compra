# Cesta Clara

[**Abrir la aplicación en el móvil**](https://aguillenpeche.github.io/Cesta-compra/)

Aplicación web progresiva (PWA) en español para organizar la compra por supermercado y comparar los precios de las etiquetas. Funciona con euros. La primera pantalla muestra datos ficticios que se ocultan al guardar el primer producto.

## Probar la app

1. Pulsa **Escanear etiqueta**. Puedes usar la cámara, la galería o la etiqueta de ejemplo.
2. Encuadra una sola etiqueta de frente. Comprueba el nombre, la marca, el formato y el importe del envase antes de guardar. Escribe el nombre de la tienda y, si conviene, la sucursal.
3. En **Mi lista**, toca el producto y elige **Escanear precio** o **Anotar precio** para registrar otra tienda. La app actualiza la lista y los subtotales.
4. Ajusta la cantidad con los controles de la ficha. Marca los productos que ya llevas en la cesta. Al quitar comprados, los precios siguen en el catálogo.

### Corregir una lectura

La app usa el tamaño y la posición de las palabras para identificar el producto. Si la marca Hacendado aparece en la etiqueta, puedes incorporarla al nombre pulsando **Añadir Hacendado**. Si solo se lee la marca, el nombre se deja en blanco.

- En **Otras lecturas** puedes elegir entre los nombres detectados cuando hay varias opciones.
- Pulsa **Señalar el nombre** para volver a leer una zona de la misma foto. Ajusta las esquinas del recuadro y pulsa **Leer selección**. Se conservan el precio, el formato y la tienda. También puedes escribir el nombre en la ficha.
- Si ya guardaste ese producto, selecciónalo en **Producto guardado** para añadir otro precio sin crear un artículo nuevo. Para corregir un nombre guardado, abre la ficha y pulsa **Editar producto**.

Para probar el escáner, abre una de estas etiquetas simuladas en otra pantalla.

- [Leche desnatada](tests/leche-desnatada.png) debe mostrar «Leche desnatada» y dejar la marca como opción.
- [Atún claro en aceite de oliva](tests/atun.png) pone el nombre en dos líneas y el peso escurrido debajo del precio.
- [Pan integral](tests/etiqueta.png) indica 750 g y 2,25 € por paquete. Los 3,00 €/kg son el precio por unidad de medida.

## Instalar y preparar sin cobertura

- En iPhone, abre el enlace en Safari. Pulsa **Compartir**, **Añadir a pantalla de inicio** y activa **Abrir como app web** si aparece. Pulsa **Añadir**.
- En Android, abre el enlace en Chrome. En el menú de los tres puntos, selecciona **Instalar y crear acceso directo** y **Instalar**. El texto depende de la versión del navegador.
- Abre la app desde su icono con conexión. En **Ajustes**, selecciona **Instalación y uso sin conexión** y **Preparar sin conexión**. Espera al mensaje que confirme la disponibilidad de la lista y el lector. Si el navegador elimina la caché, repite la descarga.

## Criterios de comparación

- Se utiliza la última observación de cada producto y tienda. Una nueva anotación para el mismo día reemplaza la anterior de esa tienda. Si hay empate, se prefiere la fecha más reciente y luego el orden alfabético.
- El nombre incluye la marca si se desea distinguirla. Se agrupan nombres equivalentes y formatos idénticos, incluidas conversiones como 500 g y 0,5 kg. Un lote de dos paquetes se mantiene separado de un único paquete. Para nombres abreviados elige un producto guardado al revisar la foto.
- Los distintos formatos del mismo nombre muestran precios normalizados en la ficha. El total se calcula en céntimos para el formato seleccionado y cantidades enteras. Para productos a granel, revisa el peso considerado.
- La lista incluye los artículos pendientes de precio. El subtotal solo suma los importes conocidos. El ahorro estimado compara la suma de mínimos con la cesta más económica en una sola tienda con precios para todos los artículos. No incluye costes de desplazamiento.
- No hay conexión con los catálogos de las cadenas. El reconocimiento puede fallar en etiquetas borrosas, reflejos, céntimos en superíndice o promociones. Los descuentos de socios y promociones por cantidad requieren revisión manual.

## Datos

El reconocimiento óptico de caracteres (OCR) se ejecuta en el dispositivo con Tesseract.js y el modelo español. El servidor entrega los archivos estáticos. La aplicación no sube las fotos, no las incluye en la copia de seguridad y no utiliza ninguna clave de API.

Los precios, la lista y las tiendas se guardan en el almacenamiento local de ese navegador. No hay sincronización automática. En **Ajustes** se puede exportar una copia JSON o restaurarla en otro móvil. Restaurar reemplaza los datos de destino. Al cambiar de navegador, dirección web o modalidad de instalación, conviene realizar una copia antes. Con **Compartir lista** se obtiene un resumen en texto.

## Desarrollo

Con Node.js 22 o superior y npm, ejecuta desde la raíz del proyecto

```sh
npm ci
npm run build
npm test
python3 -m http.server 8080 --directory dist
```

Abre [localhost](http://localhost:8080/). Para instalar en el teléfono se necesita un origen HTTPS. El acceso desde el teléfono a una IP de red local mediante HTTP puede impedir el uso del modo sin conexión.

- `web/` contiene los módulos de la aplicación, la interfaz y el service worker.
- `scripts/prepare.mjs` copia dependencias locales e inserta las firmas de los recursos en la caché de la PWA.
- `tests/` contiene las pruebas de comparación, etiquetas simuladas para el OCR y una simulación sin red.
- `npm run pages` genera la versión estática en `docs/` para GitHub Pages. Si se usa ese alojamiento, selecciona la rama `main` y el directorio `/docs` en **Settings → Pages**. Después de editar el código, regenera ese directorio antes de publicar.

Los componentes de terceros y sus licencias están recogidos en `licencias.txt` dentro de la versión compilada.
