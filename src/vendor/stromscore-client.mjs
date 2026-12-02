// Node >=22, no dependencies. Only the local Windows server uses this transport.
import net from 'node:net';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { EventEmitter } from 'node:events';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
export const schema = 'stromscore.live/1';
export function defaultDirectory() {
  const base = process.platform === 'win32' ? process.env.APPDATA : process.platform === 'darwin' ? path.join(os.homedir(), 'Library') : (process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'));
  return path.join(base, 'Stromschlag Audio', 'STROMSCORE', 'live');
}
export async function listInstances(directory = defaultDirectory()) {
  const files = await fs.readdir(directory).catch(e => { if (e.code === 'ENOENT') return []; throw e; });
  const result = [];
  for (const name of files.filter(n => n.endsWith('.json'))) {
    try { const file = path.join(directory, name); const d = JSON.parse(await fs.readFile(file, 'utf8'));
      if (d.schema === schema && d.host === '127.0.0.1') result.push({ instanceId: d.instanceId, host: d.host, port: d.port, file });
    } catch { /* Stale/partial foreign descriptors are never selected. */ }
  }
  return result;
}
export class StromscoreClient extends EventEmitter {
  constructor(file) { super(); this.file = file; this.pending = new Map(); this.state = null; this.socket = null; this.session = null; this.seq = 0; }
  async connect() {
    if (this.socket) throw new Error('Already connecting/connected');
    const d = JSON.parse(await fs.readFile(this.file, 'utf8'));
    if (d.schema !== schema || d.host !== '127.0.0.1' || !Number.isInteger(d.port) || d.port < 1 || d.port > 65535 || typeof d.token !== 'string') throw new Error('Invalid loopback descriptor');
    this.descriptor = d; this.seq = 0; this.state = null;
    const socket = net.createConnection({ host: d.host, port: d.port }); this.socket = socket;
    let input = Buffer.alloc(0), ready = false;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { reject(new Error('Authentication/state timeout')); socket.destroy(); }, 4000);
      socket.on('error', error => { if (!ready) reject(error); this.emit('connectionError', error); });
      socket.on('close', () => {
        clearTimeout(timeout); if (this.socket !== socket) return;
        this.socket = null; this.session = null; this.state = null;
        for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new Error('Disconnected; command not replayed')); }
        this.pending.clear(); if (!ready) reject(new Error('Disconnected before authenticated state')); this.emit('disconnected');
      });
      socket.on('data', chunk => {
        if (this.socket !== socket) return;
        input = Buffer.concat([input, chunk]);
        let at;
        while ((at = input.indexOf(10)) >= 0) {
          if (at > 4 * 1024 * 1024) return socket.destroy();
          const bytes = input.subarray(0, at); input = input.subarray(at + 1);
          let m; try { m = JSON.parse(bytes.toString('utf8')); } catch { return socket.destroy(); }
          if (m.schema !== schema || m.instanceId !== d.instanceId) return socket.destroy();
          if (m.type === 'hello') {
            if (this.session || typeof m.session !== 'string') return socket.destroy();
            this.session = m.session;
            socket.write(JSON.stringify({ schema, type: 'auth', instanceId: d.instanceId, session: m.session, token: d.token }) + '\n');
          } else {
            if (!this.session || m.session !== this.session) return socket.destroy();
            if (m.type === 'state') {
              if (m.simulated !== false || m.connected !== true) return socket.destroy();
              this.state = m; if (!ready) { ready = true; clearTimeout(timeout); resolve(m); } this.emit('state', m);
            } else if (m.type === 'ack') {
              const p = this.pending.get(m.seq); if (!p) continue;
              clearTimeout(p.timer); this.pending.delete(m.seq); p.resolve(m);
            }
          }
        }
        if (input.length > 4 * 1024 * 1024) socket.destroy();
      });
    });
  }
  command(payload) {
    if (!this.socket || !this.state || !this.session) return Promise.reject(new Error('Disconnected; no offline command queue'));
    const seq = ++this.seq;
    const frame = JSON.stringify({ ...payload, schema, type: 'command', instanceId: this.descriptor.instanceId, session: this.session, seq }) + '\n';
    if (Buffer.byteLength(frame) > 8192) return Promise.reject(new Error('Command too large'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(seq); reject(new Error('Command acknowledgement timeout; not retried')); }, 2000);
      this.pending.set(seq, { resolve, reject, timer }); this.socket.write(frame);
    });
  }
  disconnect() { this.socket?.destroy(); }
}
async function main() {
  const args = process.argv.slice(2);
  const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const directory = option('--directory') || defaultDirectory();
  if (args.includes('--list')) { console.log(JSON.stringify(await listInstances(directory), null, 2)); return; }
  let file = option('--file');
  if (!file && option('--instance')) file = (await listInstances(directory)).find(i => i.instanceId === option('--instance'))?.file;
  if (!file) throw new Error('Use --list, then --instance ID (or --file FILE). Never broadcast to all instances.');
  const client = new StromscoreClient(file);
  client.on('state', state => console.log(JSON.stringify(state)));
  client.on('connectionError', e => console.error(e.message));
  client.on('disconnected', () => console.error('Disconnected. No replay. Enter reconnect for a fresh handshake.'));
  await client.connect();
  for await (const line of readline.createInterface({ input: process.stdin })) {
    if (!line.trim()) continue;
    try {
      if (line === 'reconnect') await client.connect();
      else if (line === 'quit') break;
      else console.log(JSON.stringify(await client.command(JSON.parse(line))));
    } catch (e) { console.error(e.message); }
  }
  client.disconnect();
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main().catch(e => { console.error(e.message); process.exitCode = 1; });
