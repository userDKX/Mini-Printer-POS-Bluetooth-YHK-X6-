# Mini Printer POS Bluetooth (YHK/X6) para boletas y facturas

Libreria ligera para imprimir desde navegador en mini impresoras POS Bluetooth YHK/X6 (57 mm), pensada para negocios que buscan una alternativa economica y funcional.

Este paquete permite imprimir boletas, facturas, tickets e imagenes con Web Bluetooth + ESC/POS, usando configuraciones estables para impresoras de bajo costo (incluyendo modelos comercializados en marketplaces como Temu).

## Que resuelve

- Conexion Bluetooth desde navegador (sin app nativa).
- Impresion confiable en equipos economicos.
- Flujo simple para boletas, facturas y comprobantes.
- Soporte para imagenes (logos, sellos, QR renderizado, etc).

## Casos de uso

- Tiendas y minimarkets.
- Restaurantes pequeños y dark kitchens.
- Emprendimientos que emiten boletas/facturas desde web.
- Operaciones de reparto o atencion en mostrador.

## Requisitos

- Navegador Chromium con soporte Web Bluetooth.
- Sitio bajo HTTPS (o `localhost` en desarrollo).
- Impresora YHK/X6 o compatible con el perfil BLE indicado.

## Compatibilidad y ajustes

Esta libreria esta calibrada para mini printer YHK/X6 de `57 mm` (`384 dots` de ancho), que es el modelo usado en campo para esta implementacion.

Si se usa otra impresora (otro ancho de papel, otro firmware o incluso otro chipset BLE), puede ser necesario ajustar parametros para mantener calidad y estabilidad:

- `widthDots` (ancho real de la impresora)
- `chunkSize` (tamano de envio por paquete BLE)
- `chunkDelayMs` y `lineDelayMs` (pausas para evitar cortes)
- `threshold` (nivel de binarizacion para imagenes)

Ejemplo de ajuste:

```javascript
const printer = createYhkX6Printer({
  widthDots: 576,   // ejemplo para modelos de 80 mm
  chunkSize: 80,
  chunkDelayMs: 25,
  lineDelayMs: 10
});
```

## Instalacion

```bash
npm install mini-printer-pos-bluetooth
```

Si aun no lo publicas en npm, puedes instalarlo localmente:

```bash
npm install ./mini-printer-pos-bluetooth
```

## Uso rapido

```javascript
import { createYhkX6Printer } from "mini-printer-pos-bluetooth";

const printer = createYhkX6Printer();
await printer.connect();

await printer.printTicket((ctx, canvas) => {
  ctx.fillStyle = "#000";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("TIENDA EL SOL", 8, 36);

  ctx.font = "18px sans-serif";
  ctx.fillText("Boleta 000123", 8, 78);
  ctx.fillText("Total: S/ 18.50", 8, 112);
}, { height: 180 });

printer.disconnect();
```

## API principal

### `createYhkX6Printer(options?)`

Crea una instancia de `YhkX6Printer`.

### `printer.connect()`

Abre el selector Bluetooth, conecta y prepara la impresora.

### `printer.disconnect()`

Cierra la conexion activa.

### `printer.printCanvas(canvas)`

Imprime un `HTMLCanvasElement` como bitmap monocromatico.

### `printer.printImage(source, options?)`

Imprime imagen desde:

- URL (`string`)
- `Blob` / `File`
- `HTMLImageElement`
- `HTMLCanvasElement`

Opciones comunes:

- `background` (por defecto `#fff`)

### `printer.printTicket(renderFn, options?)`

Utilidad para boletas/facturas. Crea un canvas del ancho de la impresora y ejecuta `renderFn(ctx, canvas)` para que dibujes el contenido.

Opciones:

- `height` (por defecto `560`)
- `background` (por defecto `#fff`)

## Perfil tecnico por defecto

- Ancho: `384` dots (57 mm).
- Fragmentacion BLE: `chunkSize = 100`.
- Delay entre chunks: `20 ms`.
- Delay entre lineas: `8 ms`.

Estos valores priorizan estabilidad en modelos economicos.

## Buenas practicas de impresion

- Usar fuentes simples y alto contraste.
- Mantener margenes internos (8-12 px).
- Evitar bloques negros muy densos y continuos.
- Para imagenes, usar blanco y negro limpio (sin grises complejos).

## Licencia

MIT
