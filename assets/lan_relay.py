#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
机房局域网中继 + 游戏页面代理（Python 3.7+，零第三方依赖，仅用标准库）

用途：同一个机房/局域网里的同学一起玩 survivor.html「🌐 联机对战」时，
      把对局流量从「浏览器→Supabase 云端→浏览器」改成本机房内直连，
      延迟从 ~100ms 级降到 1~3ms。

用法（在房主的电脑上，也就是要当房主的那台）：
    python lan_relay.py            # 默认端口 8765
    python lan_relay.py 9000       # 自定义端口
    （Windows 若弹防火墙提示，请勾选“专用网络”并允许）

然后：
    1) 所有同学（包括房主）浏览器打开脚本打印的 HTTP 地址，例如 http://192.168.1.23:8765/
       —— 不要用 https://qiaograpple.cc.cd（HTTPS 页面连 ws:// 会被浏览器混合内容策略拦截）。
       脚本会自动把线上游戏页面（含图片/JS）代理到本机并缓存。
    2) 游戏里选最后一张模式卡「🌐 联机对战」→ 中继线路选「🏠 机房局域网」→ 中继地址留空即可
       （脚本已自动填 ws://当前页面地址）。
    3) 房主点「➕ 创建房间」，把 4 位房间码告诉同学；同学输入房间码点「🔗 加入房间」。
"""
import asyncio
import base64
import hashlib
import json
import os
import socket
import sys
import urllib.error
import urllib.request

GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
UPSTREAM = os.environ.get('LAN_UPSTREAM', 'https://qiaograpple.cc.cd')
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36'}
ROOMS = {}   # topic -> set(Client)
CACHE = {}   # path -> (content_type, body)


class Client:
    def __init__(self, reader, writer):
        self.reader = reader
        self.writer = writer
        self.topics = set()
        self.closed = False

    async def send_frame(self, opcode, data):
        if self.closed:
            return
        n = len(data)
        head = bytearray([0x80 | opcode])
        if n < 126:
            head.append(n)
        elif n < 65536:
            head.append(126); head += n.to_bytes(2, 'big')
        else:
            head.append(127); head += n.to_bytes(8, 'big')
        self.writer.write(bytes(head) + data)
        await self.writer.drain()

    async def send_json(self, obj):
        await self.send_frame(0x1, json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))


async def read_frame(reader):
    hdr = await reader.readexactly(2)
    opcode = hdr[0] & 0x0f
    masked = hdr[1] >> 7
    ln = hdr[1] & 0x7f
    if ln == 126:
        ln = int.from_bytes(await reader.readexactly(2), 'big')
    elif ln == 127:
        ln = int.from_bytes(await reader.readexactly(8), 'big')
    if ln > 4 * 1024 * 1024:
        raise ConnectionError('frame too large')
    mask = await reader.readexactly(4) if masked else None
    data = await reader.readexactly(ln) if ln else b''
    if mask:
        data = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
    return opcode, data


def fetch_upstream(path):
    try:
        req = urllib.request.Request(UPSTREAM + path, headers=UA)
        with urllib.request.urlopen(req, timeout=25) as r:
            body = r.read()
            ctype = r.headers.get('Content-Type') or 'application/octet-stream'
            if path.endswith('.html') or path.endswith('.js') or path.endswith('.css') or path.endswith('.txt'):
                if 'charset' not in ctype.lower():
                    ctype += '; charset=utf-8'
            return ctype, body
    except Exception as e:
        print('[proxy fail]', path, e, flush=True)
        return None


async def serve_http(writer, method, path):
    path = path.split('?', 1)[0]
    if path == '/' or path == '':
        path = '/survivor.html'
    if path == '/health':
        body = b'OK lan_relay alive'
        writer.write(b'HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ' + str(len(body)).encode() + b'\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n' + body)
        await writer.drain()
        return
    if path == '/favicon.ico':
        writer.write(b'HTTP/1.1 204 No Content\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
        await writer.drain()
        return
    hit = CACHE.get(path)
    if hit is None:
        loop = asyncio.get_event_loop()
        hit = await loop.run_in_executor(None, fetch_upstream, path)
        if hit is not None:
            CACHE[path] = hit
    if hit is None:
        body = '404 Not Found (upstream unavailable)'.encode('utf-8')
        writer.write(b'HTTP/1.1 404 Not Found\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: ' + str(len(body)).encode() + b'\r\nConnection: close\r\n\r\n' + body)
        await writer.drain()
        return
    ctype, body = hit
    head = ('HTTP/1.1 200 OK\r\nContent-Type: ' + ctype + '\r\nContent-Length: ' + str(len(body)) +
            '\r\nCache-Control: max-age=120\r\nConnection: close\r\n\r\n').encode('latin1')
    writer.write(head + body)
    await writer.drain()


async def on_message(cli, msg):
    ev = msg.get('event')
    topic = msg.get('topic') or ''
    ref = msg.get('ref')
    if ev == 'phx_join':
        cli.topics.add(topic)
        ROOMS.setdefault(topic, set()).add(cli)
        print('[join] %s  房间在线 %d 人' % (topic, len(ROOMS[topic])), flush=True)
        await cli.send_json({'event': 'phx_reply', 'topic': topic, 'ref': ref, 'join_ref': msg.get('join_ref'), 'payload': {'status': 'ok', 'response': {}}})
    elif ev == 'broadcast':
        payload = msg.get('payload')
        out = {'event': 'broadcast', 'topic': topic, 'payload': payload, 'ref': None}
        for peer in list(ROOMS.get(topic, ())):
            if peer is cli:
                continue
            try:
                await peer.send_json(out)
            except Exception:
                pass
    elif ev == 'heartbeat':
        await cli.send_json({'event': 'phx_reply', 'topic': 'phoenix', 'ref': ref, 'payload': {'status': 'ok', 'response': {}}})
    elif ev == 'phx_leave':
        cli.topics.discard(topic)
        ROOMS.get(topic, set()).discard(cli)
        await cli.send_json({'event': 'phx_reply', 'topic': topic, 'ref': ref, 'payload': {'status': 'ok', 'response': {}}})


async def ws_loop(cli):
    try:
        while True:
            opcode, data = await read_frame(cli.reader)
            if opcode == 0x8:      # close
                break
            if opcode == 0x9:      # ping -> pong
                await cli.send_frame(0xA, data)
                continue
            if opcode == 0xA:      # pong
                continue
            if opcode != 0x1:      # 仅处理文本帧（游戏全部用 JSON 文本）
                continue
            try:
                msg = json.loads(data.decode('utf-8'))
            except Exception:
                continue
            await on_message(cli, msg)
    except (asyncio.IncompleteReadError, ConnectionError, OSError, asyncio.CancelledError):
        pass
    finally:
        cli.closed = True
        for t in list(cli.topics):
            s = ROOMS.get(t)
            if s is not None:
                s.discard(cli)
                if not s:
                    ROOMS.pop(t, None)
        try:
            cli.writer.close()
        except Exception:
            pass


async def handle(reader, writer):
    try:
        head_bytes = await asyncio.wait_for(reader.readuntil(b'\r\n\r\n'), timeout=15)
    except Exception:
        try:
            writer.close()
        except Exception:
            pass
        return
    text = head_bytes.decode('latin1', 'replace')
    lines = text.split('\r\n')
    parts = lines[0].split(' ')
    if len(parts) < 2:
        try:
            writer.close()
        except Exception:
            pass
        return
    method, path = parts[0].upper(), parts[1]
    headers = {}
    for l in lines[1:]:
        if ':' in l:
            k, v = l.split(':', 1)
            headers[k.strip().lower()] = v.strip()
    if headers.get('upgrade', '').lower() == 'websocket':
        key = headers.get('sec-websocket-key', '')
        accept = base64.b64encode(hashlib.sha1((key + GUID).encode()).digest()).decode()
        resp = ('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n')
        writer.write(resp.encode('latin1'))
        await writer.drain()
        await ws_loop(Client(reader, writer))
    else:
        try:
            await serve_http(writer, method, path)
        except Exception as e:
            print('[http err]', e, flush=True)
        try:
            writer.close()
        except Exception:
            pass


def lan_ips():
    ips = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if not ip.startswith('127.'):
                ips.add(ip)
    except Exception:
        pass
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('10.255.255.255', 1))
        ips.add(s.getsockname()[0])
        s.close()
    except Exception:
        pass
    return sorted(ips)


async def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    server = await asyncio.start_server(handle, '0.0.0.0', port)
    ips = lan_ips()
    print('=' * 64, flush=True)
    print(' 🏠 机房局域网中继已启动（关闭本窗口或按 Ctrl+C 停止）', flush=True)
    print(' 监听端口: %d' % port, flush=True)
    print(' 请所有同学（包括房主）用浏览器打开下面这个 HTTP 地址（不是 https）：', flush=True)
    if ips:
        for ip in ips:
            print('    http://%s:%d/' % (ip, port), flush=True)
    print('    http://127.0.0.1:%d/   （仅房主本机测试用）' % port, flush=True)
    print(' 页面和资源会由本脚本自动从线上代理并缓存到内存，第一次打开稍慢。', flush=True)
    print(' 游戏内：模式选「🌐 联机对战」→ 中继线路选「🏠 机房局域网」→ 中继地址留空', flush=True)
    print('          （自动使用当前页面地址）→ 房主点创建房间 → 同学输房间码加入', flush=True)
    print(' 若同学连不上：Windows 防火墙首次弹窗请勾选“专用网络”并允许；', flush=True)
    print(' 并确认大家在同一个局域网/同一个 WiFi 下。', flush=True)
    print('=' * 64, flush=True)
    async with server:
        await server.serve_forever()


if __name__ == '__main__':
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print('\n已停止')
