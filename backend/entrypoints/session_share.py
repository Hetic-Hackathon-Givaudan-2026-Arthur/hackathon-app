"""Ephemeral, capability-based relay for a shared Accordel atelier.

The commercial owns the snapshot; client actions are relayed to that browser.
The existing analysis WebSocket remains independent. One process/replica only.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import re
import time
from dataclasses import dataclass, field

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()
logger = logging.getLogger(__name__)
ID = re.compile(r"[a-f0-9]{32}")
CHOICE_REQUEST_ID = re.compile(r"([a-f0-9]{32})(?::(fruit|sud|peau))?")
CHOICE_CATEGORIES = {"fruit", "sud", "peau"}
OWNER = re.compile(r"[a-f0-9]{64}")
CHUNK = 256 * 1024
MAX_SNAPSHOT = 64 * 1024 * 1024
MAX_ROOMS = 8
MAX_CLIENTS = 4
ROOM_TTL = 30 * 60
SNAPSHOT_FIELDS = {"company", "keywords", "insights", "images", "status", "interaction", "updatedAt"}


@dataclass(eq=False)
class Peer:
    socket: WebSocket
    controls: asyncio.Queue = field(default_factory=lambda: asyncio.Queue(maxsize=128))
    pending_snapshot: str | None = None
    wake: asyncio.Event = field(default_factory=asyncio.Event)
    task: asyncio.Task | None = None
    delta: bool = False
    client_id: str | None = None
    choice_receipts: bool = False
    last_snapshot: dict | None = None

    def control(self, message: dict) -> bool:
        try:
            self.controls.put_nowait(message)
        except asyncio.QueueFull:
            return False
        self.wake.set()
        return True

    def snapshot(self, text: str) -> None:
        # A slow client needs only the latest complete state, not every intermediate state.
        self.pending_snapshot = text
        self.wake.set()

    async def write(self) -> None:
        try:
            while True:
                await self.wake.wait()
                self.wake.clear()
                while not self.controls.empty():
                    await asyncio.wait_for(self.socket.send_json(self.controls.get_nowait()), 20)
                text, self.pending_snapshot = self.pending_snapshot, None
                if text is not None:
                    current = json.loads(text) if self.delta else None
                    patch = None
                    if current is not None and self.last_snapshot is not None:
                        changes = {key: current.get(key) for key in SNAPSHOT_FIELDS if current.get(key) != self.last_snapshot.get(key)}
                        candidate = {"type": "snapshot-patch", "changes": changes}
                        if len(json.dumps(candidate, ensure_ascii=False)) <= CHUNK:
                            patch = candidate
                    if patch is not None:
                        await asyncio.wait_for(self.socket.send_json(patch), 20)
                    else:
                        await asyncio.wait_for(self.socket.send_json({"type": "snapshot-begin"}), 20)
                        for offset in range(0, len(text), CHUNK):
                            await asyncio.wait_for(self.socket.send_json({"type": "snapshot-chunk", "data": text[offset:offset + CHUNK]}), 20)
                        await asyncio.wait_for(self.socket.send_json({"type": "snapshot-end"}), 20)
                    self.last_snapshot = current
        except (WebSocketDisconnect, RuntimeError, OSError, asyncio.TimeoutError):
            try:
                await self.socket.close(code=1011)
            except (RuntimeError, OSError, WebSocketDisconnect):
                pass

    async def stop(self) -> None:
        if self.task:
            self.task.cancel()
            await asyncio.gather(self.task, return_exceptions=True)


@dataclass
class Room:
    host: Peer | None = None
    clients: set[Peer] = field(default_factory=set)
    snapshot: str | None = None
    touched: float = field(default_factory=time.monotonic)

    def presence(self) -> None:
        for client in self.clients:
            client.control({"type": "presence", "hostOnline": self.host is not None})
        if self.host:
            self.host.control({"type": "presence", "clientCount": len(self.clients)})


class SessionHub:
    def __init__(self) -> None:
        self.rooms: dict[str, Room] = {}

    def prune(self) -> None:
        now = time.monotonic()
        for room_id, room in list(self.rooms.items()):
            if not room.host and not room.clients and now - room.touched >= ROOM_TTL:
                self.rooms.pop(room_id)

    def expire_when_empty(self, room: Room) -> None:
        if room.host or room.clients:
            return
        room.touched = time.monotonic()
        asyncio.get_running_loop().call_later(ROOM_TTL + 1, self.prune)

    def make_space(self) -> bool:
        self.prune()
        if len(self.rooms) < MAX_ROOMS:
            return True
        idle = [(key, room) for key, room in self.rooms.items() if not room.host and not room.clients]
        if not idle:
            return False
        oldest, _ = min(idle, key=lambda item: item[1].touched)
        self.rooms.pop(oldest)
        return True


def valid_snapshot(text: str) -> bool:
    try:
        value = json.loads(text)
    except (ValueError, RecursionError):
        return False
    return (isinstance(value, dict) and isinstance(value.get("company"), str)
            and all(isinstance(value.get(key), list) for key in ("images", "keywords", "insights"))
            and value.get("status") in ("idle", "running", "paused", "finished")
            and isinstance(value.get("updatedAt"), (int, float)))


def client_action(message: dict) -> dict | None:
    """Allow only the events expected by the commercial; no URLs or snapshots."""
    kind = message.get("type")
    if kind == "speech-final":
        identity, text = message.get("id"), message.get("text")
        if isinstance(identity, str) and 0 < len(identity) <= 100 and isinstance(text, str) and 0 < len(text.strip()) <= 20000:
            return {"type": kind, "id": identity, "text": text.strip()}
    elif kind == "speech-state":
        if (isinstance(message.get("listening"), bool) and isinstance(message.get("supported"), bool)
                and isinstance(message.get("interim"), str) and isinstance(message.get("error"), str)):
            return {"type": kind, "listening": message["listening"], "supported": message["supported"],
                    "interim": message["interim"][:20000], "error": message["error"][:1000]}
    elif kind in ("choice", "choice-dismiss"):
        category, request = message.get("categoryId"), message.get("requestId")
        # Room/client IDs remain strict 32-hex. Choice requests use
        # `${nonce}:${categoryId}` in the real UI; accept legacy bare nonces too.
        if not isinstance(category, str) or category not in CHOICE_CATEGORIES or not isinstance(request, str):
            return None
        match = CHOICE_REQUEST_ID.fullmatch(request)
        if not match or (match.group(2) is not None and match.group(2) != category):
            return None
        result = {"type": kind, "categoryId": category, "requestId": request}
        if kind == "choice":
            option = message.get("optionId")
            if "optionId" not in message or (option is not None and (not isinstance(option, str) or not 0 < len(option) <= 100 or not isinstance(message.get("fallback"), bool))):
                return None
            result["optionId"] = option
            if option is not None:
                result["fallback"] = message["fallback"]
        return result
    return None


@router.websocket("/ws/session")
async def session_endpoint(socket: WebSocket) -> None:
    await socket.accept()
    hub: SessionHub = socket.app.state.session_hub
    peer = Peer(socket)
    room: Room | None = None
    role = None
    chunks: list[str] | None = None
    size = 0
    try:
        raw = await asyncio.wait_for(socket.receive_text(), 8)
        if len(raw) > 2048:
            await socket.close(code=1008)
            return
        hello = json.loads(raw)
        if not isinstance(hello, dict):
            await socket.close(code=1008)
            return
        room_id, role = hello.get("roomId"), hello.get("role")
        if hello.get("type") != "join" or not isinstance(room_id, str) or not ID.fullmatch(room_id) or role not in ("commercial", "client"):
            await socket.close(code=1008)
            return
        hub.prune()
        if role == "commercial":
            secret = hello.get("ownerKey")
            if not isinstance(secret, str) or not OWNER.fullmatch(secret) or hashlib.sha256(secret.encode()).hexdigest()[:32] != room_id:
                await socket.close(code=1008)
                return
            if room_id not in hub.rooms:
                if not hub.make_space():
                    await socket.close(code=1013)
                    return
                hub.rooms[room_id] = Room()
            room = hub.rooms[room_id]
            old = room.host
            room.host = peer
            room.touched = time.monotonic()
            if old:
                # Reconnect may replace an old TCP connection not yet detected as closed.
                await old.stop()
                try:
                    await old.socket.close(code=4001)
                except (RuntimeError, OSError, WebSocketDisconnect):
                    pass
        else:
            room = hub.rooms.get(room_id)
            if not room:
                await socket.send_json({"type": "waiting"})
                await socket.close(code=4004)
                return
            identity = hello.get("clientId")
            peer.client_id = identity if isinstance(identity, str) and ID.fullmatch(identity) else None
            peer.choice_receipts = hello.get("choiceReceipts") is True
            # A reconnect must not consume another slot or leave a stale peer.
            previous = next((p for p in room.clients if peer.client_id and p.client_id == peer.client_id), None)
            if previous:
                room.clients.discard(previous)
                await previous.stop()
                try:
                    await previous.socket.close(code=4001)
                except (RuntimeError, OSError, WebSocketDisconnect):
                    pass
            if len(room.clients) >= MAX_CLIENTS:
                await socket.close(code=1013)
                return
            room.clients.add(peer)
        peer.delta = hello.get("delta") is True
        peer.control({"type": "ready", **({"delta": True} if peer.delta else {})})
        if role == "client" and room.snapshot is not None:
            peer.snapshot(room.snapshot)
        room.presence()
        peer.task = asyncio.create_task(peer.write())
        logger.info("atelier.join role=%s clients=%d", role, len(room.clients))
        while True:
            raw = await socket.receive_text()
            if len(raw) > CHUNK * 6 + 1024:
                await socket.close(code=1009)
                break
            try:
                message = json.loads(raw)
            except (ValueError, RecursionError):
                continue
            if not isinstance(message, dict):
                continue
            kind = message.get("type")
            if kind == "ping":
                peer.control({"type": "pong"})
                continue
            if role == "commercial":
                if room.host is not peer:
                    break
                if kind == "snapshot-patch" and peer.delta and room.snapshot is not None and chunks is None:
                    changes = message.get("changes")
                    if not isinstance(changes, dict) or not changes.keys() <= SNAPSHOT_FIELDS:
                        peer.control({"type": "error", "message": "Modification invalide."})
                        continue
                    current = json.loads(room.snapshot)
                    for key, value in changes.items():
                        if key in ("interaction", "status") and value is None:
                            current.pop(key, None)
                        else:
                            current[key] = value
                    text = json.dumps(current, ensure_ascii=False, separators=(",", ":"))
                    if len(text) <= MAX_SNAPSHOT and valid_snapshot(text):
                        room.snapshot = text
                        for client in room.clients:
                            client.snapshot(text)
                    else:
                        peer.control({"type": "error", "message": "Modification invalide."})
                elif kind == "snapshot-begin":
                    chunks, size = [], 0
                elif kind == "snapshot-chunk" and chunks is not None:
                    data = message.get("data")
                    if not isinstance(data, str) or len(data) > CHUNK or len(chunks) >= MAX_SNAPSHOT // CHUNK + 1 or size + len(data) > MAX_SNAPSHOT:
                        chunks = None
                        peer.control({"type": "error", "message": "Composition trop volumineuse (64 Mo maximum)."})
                    elif data:
                        chunks.append(data)
                        size += len(data)
                elif kind == "snapshot-end" and chunks is not None:
                    text, chunks = "".join(chunks), None
                    if valid_snapshot(text):
                        room.snapshot = text
                        for client in room.clients:
                            client.snapshot(text)
                    else:
                        peer.control({"type": "error", "message": "Composition invalide."})
            elif peer not in room.clients:
                break
            elif kind == "request":
                if room.snapshot is not None:
                    peer.snapshot(room.snapshot)
                room.presence()
            else:
                action = client_action(message)
                if not action:
                    if kind in ("choice", "choice-dismiss"):
                        # Do not silently drop malformed decisions. Avoid logging
                        # untrusted payloads (which could contain private data).
                        logger.warning("atelier.choice.rejected reason=invalid_action")
                        request_id = message.get("requestId")
                        if peer.choice_receipts and isinstance(request_id, str) and 0 < len(request_id) <= 83:
                            peer.control({"type": "choice-receipt", "requestId": request_id, "status": "rejected"})
                        else:
                            peer.control({"type": "error", "message": "Choix invalide : vérifiez la version de l’application."})
                    continue
                if peer.choice_receipts and kind in ("choice", "choice-dismiss"):
                    # Reject stale nonces before forwarding. The commercial's
                    # next authoritative snapshot (lastDecision) is the true ACK.
                    state = json.loads(room.snapshot) if room.snapshot else {}
                    interaction = state.get("interaction")
                    request = interaction.get("request") if isinstance(interaction, dict) else None
                    if (not isinstance(request, dict) or request.get("requestId") != action["requestId"]
                            or request.get("categoryId") != action["categoryId"] or state.get("status") not in ("running", "paused")):
                        receipt = "closed"
                        if room.snapshot is not None:
                            peer.snapshot(room.snapshot)
                    elif room.host and room.host.control(action):
                        receipt = "forwarded"
                    else:
                        receipt = "waiting"
                    peer.control({"type": "choice-receipt", "requestId": action["requestId"], "status": receipt})
                    logger.info("atelier.choice.%s request_id=%s category=%s", receipt, action["requestId"], action["categoryId"])
                elif room.host and not room.host.control(action):
                    peer.control({"type": "error", "message": "Commercial occupé : action non transmise."})
    except asyncio.TimeoutError:
        logger.debug("atelier.join.timeout")
    except (WebSocketDisconnect, RuntimeError, OSError, ValueError, RecursionError, KeyError):
        pass
    finally:
        # Update presence before the first await: ASGI teardown can cancel this task.
        if room:
            changed = False
            if role == "commercial" and room.host is peer:
                room.host = None
                room.touched = time.monotonic()
                changed = True
            elif role == "client" and peer in room.clients:
                room.clients.discard(peer)
                changed = True
            if changed:
                room.presence()
                hub.expire_when_empty(room)
        await peer.stop()
        try:
            await socket.close()
        except (RuntimeError, OSError, WebSocketDisconnect):
            pass
