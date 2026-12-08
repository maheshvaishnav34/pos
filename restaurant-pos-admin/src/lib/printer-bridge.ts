import {
  enqueueOfflinePrintJob,
  listOfflinePrintJobs,
  removeOfflinePrintJob,
} from './offline-db.js';
import { useOfflineSyncStore } from '@/stores/offline-sync.store.js';

export interface ThermalPrintLine {
  name: string;
  qty: number;
  price?: string;
  notes?: string;
}

export interface ThermalPrintPayload {
  type: 'KOT' | 'RECEIPT';
  title: string;
  subtitle?: string;
  orderNumber?: string;
  tableNumber?: string;
  lines: ThermalPrintLine[];
  subtotal?: string;
  tax?: string;
  total?: string;
  footer?: string;
  width?: '58mm' | '80mm';
}

interface SerialPortLike {
  writable?: WritableStream<Uint8Array>;
  open: (options: { baudRate: number }) => Promise<void>;
}

/** Builds standard ESC/POS byte stream for 58mm or 80mm thermal printers. */
export function buildEscPosBytes(payload: ThermalPrintPayload): Uint8Array {
  const cols = payload.width === '58mm' ? 32 : 42;
  const divider = `${'-'.repeat(cols)}\n`;
  const lines: string[] = [
    '\x1B@', // Initialize printer
    '\x1Ba\x01', // Center align
    `\x1BE\x01${payload.title}\x1BE\x00\n`,
  ];

  if (payload.subtitle) lines.push(`${payload.subtitle}\n`);
  if (payload.orderNumber) lines.push(`Order: ${payload.orderNumber}\n`);
  if (payload.tableNumber) lines.push(`Table: ${payload.tableNumber}\n`);
  lines.push('\x1Ba\x00', divider);

  for (const item of payload.lines) {
    const qtyLabel = `${item.qty}x ${item.name}`;
    if (item.price) {
      const gap = Math.max(1, cols - qtyLabel.length - item.price.length);
      lines.push(`${qtyLabel}${' '.repeat(gap)}${item.price}\n`);
    } else {
      lines.push(`${qtyLabel}\n`);
    }
    if (item.notes) {
      lines.push(`   * ${item.notes}\n`);
    }
  }

  lines.push(divider);
  if (payload.subtotal) lines.push(`Subtotal: ${payload.subtotal}\n`);
  if (payload.tax) lines.push(`Tax:      ${payload.tax}\n`);
  if (payload.total) lines.push(`\x1BE\x01TOTAL:    ${payload.total}\x1BE\x00\n`);
  if (payload.footer) lines.push(`\n\x1Ba\x01${payload.footer}\n`);
  lines.push('\n\n\x1DV\x00'); // Partial cut

  return new TextEncoder().encode(lines.join(''));
}

export function buildThermalHtml(payload: ThermalPrintPayload): string {
  const widthCss = payload.width === '58mm' ? '58mm' : '80mm';
  const rowsHtml = payload.lines
    .map(
      (line) => `
      <tr>
        <td style="padding:2px 0;vertical-align:top;">
          <strong>${line.qty}x</strong> ${escapeHtml(line.name)}
          ${line.notes ? `<div style="font-size:10px;color:#555;">* ${escapeHtml(line.notes)}</div>` : ''}
        </td>
        <td style="padding:2px 0;text-align:right;white-space:nowrap;">${line.price ? escapeHtml(line.price) : ''}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(payload.title)}</title>
    <style>
      @page { size: ${widthCss} auto; margin: 4mm; }
      body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; width: ${widthCss}; margin: 0 auto; font-size: 12px; color: #111; }
      h1 { font-size: 14px; margin: 0 0 2px; text-align: center; }
      .meta { text-align: center; font-size: 11px; margin-bottom: 6px; }
      hr { border: none; border-top: 1px dashed #444; margin: 6px 0; }
      table { width: 100%; border-collapse: collapse; }
      .totals { font-size: 12px; }
      .totals div { display: flex; justify-content: space-between; margin: 2px 0; }
      .grand { font-weight: 700; font-size: 13px; border-top: 1px dashed #444; padding-top: 4px; margin-top: 4px; }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(payload.title)}</h1>
    <div class="meta">
      ${payload.subtitle ? `<div>${escapeHtml(payload.subtitle)}</div>` : ''}
      ${payload.orderNumber ? `<div>Order #${escapeHtml(payload.orderNumber)}</div>` : ''}
      ${payload.tableNumber ? `<div>Table: ${escapeHtml(payload.tableNumber)}</div>` : ''}
    </div>
    <hr />
    <table><tbody>${rowsHtml}</tbody></table>
    <hr />
    <div class="totals">
      ${payload.subtotal ? `<div><span>Subtotal</span><span>${escapeHtml(payload.subtotal)}</span></div>` : ''}
      ${payload.tax ? `<div><span>Tax</span><span>${escapeHtml(payload.tax)}</span></div>` : ''}
      ${payload.total ? `<div class="grand"><span>Total</span><span>${escapeHtml(payload.total)}</span></div>` : ''}
    </div>
    ${payload.footer ? `<p style="text-align:center;font-size:10px;margin-top:8px;">${escapeHtml(payload.footer)}</p>` : ''}
  </body>
</html>`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function tryWebSerialPrint(bytes: Uint8Array): Promise<boolean> {
  const nav = navigator as Navigator & {
    serial?: { getPorts: () => Promise<SerialPortLike[]> };
  };
  if (!nav.serial) return false;

  const ports = await nav.serial.getPorts();
  const port = ports[0];
  if (!port) return false;

  if (!port.writable) {
    await port.open({ baudRate: 9600 });
  }
  if (!port.writable) return false;

  const writer = port.writable.getWriter();
  try {
    await writer.write(bytes);
    return true;
  } finally {
    writer.releaseLock();
  }
}

function tryBrowserPrint(html: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const frame = document.createElement('iframe');
  frame.title = 'Thermal Print Frame';
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  frame.style.visibility = 'hidden';
  document.body.appendChild(frame);

  const doc = frame.contentDocument;
  if (!doc || !frame.contentWindow) {
    frame.remove();
    return false;
  }

  doc.open();
  doc.write(html);
  doc.close();
  frame.contentWindow.focus();
  frame.contentWindow.print();
  window.setTimeout(() => frame.remove(), 1500);
  return true;
}

/**
 * Dispatches a KOT or thermal receipt. If printer communication fails (e.g. popup/print blocked
 * or no attached serial printer when forced to hardware), stores the job in the encrypted print retry queue.
 */
export async function dispatchThermalPrint(
  outletId: string,
  payload: ThermalPrintPayload,
): Promise<{ ok: boolean; queuedJobId?: string; error?: string }> {
  const label = `${payload.type} ${payload.orderNumber ?? payload.title}`;
  try {
    const bytes = buildEscPosBytes(payload);
    const serialSent = await tryWebSerialPrint(bytes);
    if (serialSent) return { ok: true };

    const printed = tryBrowserPrint(buildThermalHtml(payload));
    if (printed) return { ok: true };

    throw new Error('Thermal printer bridge unavailable in current context');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Thermal print dispatch failed';
    const jobId = `prt-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    await enqueueOfflinePrintJob(jobId, outletId, label, payload, message);
    useOfflineSyncStore.getState().addFailedPrintJob({
      label,
      error: message,
    });
    return { ok: false, queuedJobId: jobId, error: message };
  }
}

export async function retryQueuedThermalPrint(jobId: string, outletId: string): Promise<boolean> {
  const jobs = await listOfflinePrintJobs<ThermalPrintPayload>();
  const target = jobs.find((j) => j.id === jobId);
  if (target?.payload) {
    const res = await dispatchThermalPrint(outletId, target.payload);
    if (res.ok) {
      await removeOfflinePrintJob(jobId);
      useOfflineSyncStore.getState().removeFailedPrintJob(jobId);
      return true;
    }
    return false;
  }

  // Fallback for localStorage-only entries
  const fallbackPrinted = tryBrowserPrint(
    buildThermalHtml({
      type: 'KOT',
      title: 'Retry Print Job',
      lines: [{ name: `Job ${jobId}`, qty: 1 }],
    }),
  );
  if (fallbackPrinted) {
    useOfflineSyncStore.getState().removeFailedPrintJob(jobId);
  }
  return fallbackPrinted;
}
