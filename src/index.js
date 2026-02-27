const DEFAULT_PROFILE = {
  serviceUuid: "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  writeCharUuid: "49535343-8841-43f4-a8d4-ecbe34729bb3",
  notifyCharUuid: "49535343-1e4d-4bd9-ba61-23c647249616",
  widthDots: 384,
  chunkSize: 100,
  chunkDelayMs: 20,
  lineDelayMs: 8,
  initDelayMs: 150,
  threshold: 200
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assertCanvas(canvas) {
  if (!canvas || typeof canvas.getContext !== "function") {
    throw new Error("Se requiere un HTMLCanvasElement valido");
  }
}

function isHtmlImageElement(value) {
  return typeof HTMLImageElement !== "undefined" && value instanceof HTMLImageElement;
}

function createCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  return canvas;
}

function initPacket() {
  return new Uint8Array([0x1b, 0x40]);
}

function rasterPacket(bitmapData, widthBytes, heightLines) {
  const header = new Uint8Array([
    0x1d, 0x76, 0x30, 0x00,
    widthBytes & 0xff, (widthBytes >> 8) & 0xff,
    heightLines & 0xff, (heightLines >> 8) & 0xff
  ]);
  const packet = new Uint8Array(header.length + bitmapData.length);
  packet.set(header);
  packet.set(bitmapData, header.length);
  return packet;
}

function feedPacket(lines = 4) {
  const feeds = new Uint8Array(lines);
  feeds.fill(0x0a);
  return feeds;
}

function canvasToBitmapLines(canvas, { widthDots, threshold }) {
  assertCanvas(canvas);
  const widthBytes = widthDots / 8;
  const ctx = canvas.getContext("2d");
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = imageData;
  const lines = [];

  for (let y = 0; y < canvas.height; y++) {
    const line = new Uint8Array(widthBytes);
    for (let byteIndex = 0; byteIndex < widthBytes; byteIndex++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = byteIndex * 8 + bit;
        if (x >= canvas.width) continue;
        const pixelIndex = (y * canvas.width + x) * 4;
        const r = data[pixelIndex];
        const g = data[pixelIndex + 1];
        const b = data[pixelIndex + 2];
        const gray = r * 0.299 + g * 0.587 + b * 0.114;
        if (gray < threshold) {
          byte |= 0x80 >> bit;
        }
      }
      line[byteIndex] = byte;
    }
    lines.push(line);
  }

  return lines;
}

async function loadImageFromString(url) {
  const image = new Image();
  image.decoding = "async";
  image.crossOrigin = "anonymous";

  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error("No se pudo cargar la imagen"));
    image.src = url;
  });

  return image;
}

async function imageSourceToCanvas(source, { widthDots, background = "#fff" }) {
  if (typeof document === "undefined") {
    throw new Error("printImage solo funciona en entorno navegador");
  }

  if (source && typeof source.getContext === "function") {
    return source;
  }

  let image = null;
  let objectUrl = null;

  if (isHtmlImageElement(source)) {
    image = source;
    if (!image.complete) {
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error("No se pudo cargar la imagen"));
      });
    }
  } else if (typeof source === "string") {
    image = await loadImageFromString(source);
  } else if (typeof Blob !== "undefined" && source instanceof Blob) {
    objectUrl = URL.createObjectURL(source);
    image = await loadImageFromString(objectUrl);
  } else {
    throw new Error("Formato de imagen no soportado");
  }

  const targetWidth = widthDots;
  const scale = targetWidth / image.width;
  const targetHeight = Math.max(1, Math.round(image.height * scale));
  const canvas = createCanvas(targetWidth, targetHeight);
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, targetWidth, targetHeight);

  if (objectUrl) {
    URL.revokeObjectURL(objectUrl);
  }

  return canvas;
}

export class YhkX6Printer {
  constructor(options = {}) {
    this.profile = { ...DEFAULT_PROFILE, ...options };
    this.device = null;
    this.writeCharacteristic = null;
  }

  static get defaultProfile() {
    return { ...DEFAULT_PROFILE };
  }

  isSupported() {
    return typeof navigator !== "undefined" && !!navigator.bluetooth;
  }

  isConnected() {
    return !!(this.writeCharacteristic && this.device?.gatt?.connected);
  }

  async connect() {
    if (!this.isSupported()) {
      throw new Error("Web Bluetooth no esta soportado en este navegador");
    }

    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [this.profile.serviceUuid] }]
    });

    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(this.profile.serviceUuid);
    this.writeCharacteristic = await service.getCharacteristic(this.profile.writeCharUuid);

    try {
      const notifyChar = await service.getCharacteristic(this.profile.notifyCharUuid);
      await notifyChar.startNotifications();
    } catch (_error) {
      // Notificaciones opcionales por compatibilidad.
    }

    this.device = device;
    this.device.addEventListener("gattserverdisconnected", () => {
      this.writeCharacteristic = null;
      this.device = null;
    });

    return device;
  }

  disconnect() {
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.device = null;
    this.writeCharacteristic = null;
  }

  async sendData(data) {
    if (!this.writeCharacteristic) {
      throw new Error("La impresora no esta conectada");
    }

    for (let offset = 0; offset < data.length; offset += this.profile.chunkSize) {
      const chunk = data.slice(offset, Math.min(offset + this.profile.chunkSize, data.length));
      await this.writeCharacteristic.writeValueWithoutResponse(chunk);
      if (offset + this.profile.chunkSize < data.length) {
        await sleep(this.profile.chunkDelayMs);
      }
    }
  }

  async printBitmapLines(bitmapLines) {
    const widthBytes = this.profile.widthDots / 8;
    await this.sendData(initPacket());
    await sleep(this.profile.initDelayMs);

    for (const line of bitmapLines) {
      const packet = rasterPacket(line, widthBytes, 1);
      await this.sendData(packet);
      await sleep(this.profile.lineDelayMs);
    }

    await this.sendData(feedPacket(4));
  }

  async printCanvas(canvas) {
    const bitmapLines = canvasToBitmapLines(canvas, this.profile);
    await this.printBitmapLines(bitmapLines);
  }

  async printImage(source, options = {}) {
    const canvas = await imageSourceToCanvas(source, {
      widthDots: this.profile.widthDots,
      ...options
    });
    await this.printCanvas(canvas);
  }

  async printTicket(renderFn, options = {}) {
    if (typeof renderFn !== "function") {
      throw new Error("renderFn debe ser una funcion");
    }

    const height = options.height ?? 560;
    const background = options.background ?? "#fff";
    const canvas = createCanvas(this.profile.widthDots, height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await renderFn(ctx, canvas);
    await this.printCanvas(canvas);
  }
}

export function createYhkX6Printer(options = {}) {
  return new YhkX6Printer(options);
}

export const yhkX6Profile = { ...DEFAULT_PROFILE };
