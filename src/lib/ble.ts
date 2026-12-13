// Heart-rate monitors (chest straps, many watches in broadcast mode) over Web Bluetooth. Chrome / Edge on desktop and Android only.
export interface HrSample { hr: number; rr: number[] }   // rr in milliseconds

export function parseHeartRate(dv: DataView): HrSample {
  const flags = dv.getUint8(0); let o = 1, hr: number;
  if (flags & 0x01) { hr = dv.getUint16(o, true); o += 2; } else { hr = dv.getUint8(o); o += 1; }
  if (flags & 0x08) o += 2;                       // energy expended
  const rr: number[] = [];
  if (flags & 0x10) while (o + 1 < dv.byteLength) { rr.push((dv.getUint16(o, true) / 1024) * 1000); o += 2; }
  return { hr, rr };
}

export const bleSupported = () => typeof navigator !== "undefined" && "bluetooth" in navigator;

export class HeartRateBle {
  private device: any = null; private ch: any = null; private handler: ((e: Event) => void) | null = null;
  name = "";
  async connect(onSample: (s: HrSample) => void, onDisconnect: () => void) {
    const nav = navigator as any;
    this.device = await nav.bluetooth.requestDevice({ filters: [{ services: ["heart_rate"] }] });
    this.name = this.device.name ?? "heart-rate sensor";
    this.device.addEventListener("gattserverdisconnected", onDisconnect);
    const server = await this.device.gatt.connect(); const svc = await server.getPrimaryService("heart_rate");
    this.ch = await svc.getCharacteristic("heart_rate_measurement");
    this.handler = (e: Event) => { const dv = (e.target as any).value as DataView; onSample(parseHeartRate(dv)); };
    this.ch.addEventListener("characteristicvaluechanged", this.handler);
    await this.ch.startNotifications();
  }
  disconnect() { try { if (this.ch && this.handler) this.ch.removeEventListener("characteristicvaluechanged", this.handler); this.device?.gatt?.disconnect(); } catch { /* ignore */ } this.ch = null; this.device = null; }
}
