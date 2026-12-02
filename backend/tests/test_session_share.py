"""Independent network relay tests; no Ollama, S3, or Neon required."""
import hashlib
import json
import unittest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect
from entrypoints.session_share import SessionHub, router, CHUNK, client_action


def room_id(key):
    return hashlib.sha256(key.encode()).hexdigest()[:32]


def join(ws, key, role):
    hello = {"type": "join", "roomId": room_id(key), "role": role}
    if role == "commercial":
        hello["ownerKey"] = key
    ws.send_json(hello)
    assert ws.receive_json() == {"type": "ready"}


def send_snapshot(ws, snapshot):
    text = json.dumps(snapshot)
    ws.send_json({"type": "snapshot-begin"})
    for i in range(0, len(text), CHUNK):
        ws.send_json({"type": "snapshot-chunk", "data": text[i:i + CHUNK]})
    ws.send_json({"type": "snapshot-end"})


def read_snapshot(ws):
    assert ws.receive_json() == {"type": "snapshot-begin"}
    chunks = []
    while True:
        msg = ws.receive_json()
        if msg["type"] == "snapshot-end":
            return json.loads("".join(chunks))
        assert msg["type"] == "snapshot-chunk"
        chunks.append(msg["data"])


def state(status="running"):
    return {"company": "900.care", "status": status, "updatedAt": 1,
            "keywords": [{"text": "Agrumes", "origin": "client", "sources": []}],
            "insights": [{"text": "Méditerranée 🍋", "origin": "interpretation", "sources": []}],
            "images": [{"id": "1", "src": "data:image/jpeg;base64," + "a" * (CHUNK * 2 + 23),
                        "title": "Citron", "alt": "Citron", "category": "Inspiration", "origin": "interpretation", "sources": []}],
            "interaction": {"ids": ["fruit"], "choices": {}, "request": {"categoryId": "fruit", "requestId": "a" * 32 + ":fruit"}}}


class SessionRelayTest(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.state.session_hub = SessionHub()
        app.include_router(router)
        self.client = self.enterContext(TestClient(app))
        self.key = "b" * 64

    def test_waiting_and_owner_auth(self):
        with self.client.websocket_connect("/ws/session") as viewer:
            viewer.send_json({"type": "join", "roomId": room_id(self.key), "role": "client"})
            self.assertEqual(viewer.receive_json(), {"type": "waiting"})
            with self.assertRaises(WebSocketDisconnect):
                viewer.receive_json()
        with self.client.websocket_connect("/ws/session") as attacker:
            attacker.send_json({"type": "join", "roomId": room_id(self.key), "role": "commercial", "ownerKey": "c" * 64})
            with self.assertRaises(WebSocketDisconnect) as error:
                attacker.receive_json()
            self.assertEqual(error.exception.code, 1008)

    def test_live_snapshot_two_devices_and_actions(self):
        with self.client.websocket_connect("/ws/session") as host:
            join(host, self.key, "commercial")
            self.assertEqual(host.receive_json()["clientCount"], 0)
            with self.client.websocket_connect("/ws/session") as viewer:
                join(viewer, self.key, "client")
                self.assertEqual(viewer.receive_json(), {"type": "presence", "hostOnline": True})
                self.assertEqual(host.receive_json()["clientCount"], 1)
                original = state()
                send_snapshot(host, original)
                self.assertEqual(read_snapshot(viewer), original)
                speech = {"type": "speech-final", "id": "unique-id", "text": "J'aime les agrumes"}
                viewer.send_json(speech)
                self.assertEqual(host.receive_json(), speech)
                mic = {"type": "speech-state", "supported": True, "listening": True, "interim": "citron", "error": ""}
                viewer.send_json(mic)
                self.assertEqual(host.receive_json(), mic)
                action = {"type": "choice", "categoryId": "fruit", "requestId": "a" * 32 + ":fruit", "optionId": "citron", "fallback": False}
                viewer.send_json({**action, "src": "https://invalid.example"})
                self.assertEqual(host.receive_json(), action)
                send_snapshot(host, state("paused"))
                self.assertEqual(read_snapshot(viewer)["status"], "paused")
                # A client cannot publish a forged state or impersonate the commercial.
                send_snapshot(viewer, state("finished"))
                viewer.send_json({"type": "ping"})
                self.assertEqual(viewer.receive_json(), {"type": "pong"})
            self.assertEqual(host.receive_json()["clientCount"], 0)
            with self.client.websocket_connect("/ws/session") as late:
                join(late, self.key, "client")
                self.assertTrue(late.receive_json()["hostOnline"])
                self.assertEqual(read_snapshot(late)["status"], "paused")
                self.assertEqual(host.receive_json()["clientCount"], 1)
                send_snapshot(host, state("finished"))
                self.assertEqual(read_snapshot(late)["status"], "finished")

    def test_delta_and_late_join(self):
        with self.client.websocket_connect('/ws/session') as host:
            host.send_json({'type':'join','roomId':room_id(self.key),'role':'commercial','ownerKey':self.key,'delta':True})
            self.assertEqual(host.receive_json(), {'type':'ready','delta':True})
            host.receive_json()
            with self.client.websocket_connect('/ws/session') as viewer:
                viewer.send_json({'type':'join','roomId':room_id(self.key),'role':'client','delta':True})
                self.assertEqual(viewer.receive_json(), {'type':'ready','delta':True})
                viewer.receive_json(); host.receive_json()
                first = state()
                first['images'][0]['src'] = 'https://backend.example/api/images/abc.def'
                send_snapshot(host, first)
                self.assertEqual(read_snapshot(viewer), first)
                host.send_json({'type':'snapshot-patch','changes':{'status':'paused','updatedAt':2}})
                self.assertEqual(viewer.receive_json(), {'type':'snapshot-patch','changes':{'status':'paused','updatedAt':2}})
                with self.client.websocket_connect('/ws/session') as late:
                    join(late, self.key, 'client')
                    late.receive_json()
                    self.assertEqual(read_snapshot(late), {**first, 'status':'paused', 'updatedAt':2})

    def test_choice_request_id_format(self):
        for category in ("fruit", "sud", "peau"):
            for kind in ("choice", "choice-dismiss"):
                action = {"type": kind, "categoryId": category, "requestId": "a" * 32 + ":" + category}
                if kind == "choice":
                    action.update(optionId="example", fallback=True)
                self.assertEqual(client_action(action), action)
                self.assertEqual(client_action({**action, "requestId": "a" * 32}), {**action, "requestId": "a" * 32})
                self.assertIsNone(client_action({**action, "requestId": "a" * 32 + ":other"}))
                self.assertIsNone(client_action({**action, "requestId": "a" * 31 + ":" + category}))
                other = "sud" if category == "fruit" else "fruit"
                self.assertIsNone(client_action({**action, "requestId": "a" * 32 + ":" + other}))
        self.assertIsNone(client_action({"type": "choice", "categoryId": "unknown", "requestId": "a" * 32, "optionId": "x", "fallback": True}))

    def test_choice_receipts_and_stale_nonce(self):
        with self.client.websocket_connect('/ws/session') as host:
            join(host, self.key, 'commercial')
            host.receive_json()
            with self.client.websocket_connect('/ws/session') as viewer:
                viewer.send_json({'type':'join','roomId':room_id(self.key),'role':'client','clientId':'f'*32,'choiceReceipts':True})
                self.assertEqual(viewer.receive_json(), {'type':'ready'})
                viewer.receive_json(); host.receive_json()
                first = state()
                send_snapshot(host, first)
                read_snapshot(viewer)
                action = {'type':'choice','categoryId':'fruit','requestId':'a'*32+':fruit','optionId':'citron','fallback':True}
                invalid = {**action, 'requestId': 'a'*32+':sud'}
                viewer.send_json(invalid)
                self.assertEqual(viewer.receive_json(), {'type':'choice-receipt','requestId':invalid['requestId'],'status':'rejected'})
                viewer.send_json(action)
                self.assertEqual(host.receive_json(), action)
                self.assertEqual(viewer.receive_json(), {'type':'choice-receipt','requestId':'a'*32+':fruit','status':'forwarded'})
                # Forwarding does not acknowledge application; the owner must publish it.
                first['interaction'] = {'ids':['fruit'],'choices':{'fruit':{'option':{'id':'citron'}}},'lastDecision':{'categoryId':'fruit','requestId':'a'*32+':fruit','optionId':'citron','dismissed':False}}
                send_snapshot(host, first)
                self.assertEqual(read_snapshot(viewer), first)
                viewer.send_json(action)
                self.assertEqual(viewer.receive_json(), {'type':'choice-receipt','requestId':'a'*32+':fruit','status':'closed'})
                self.assertEqual(read_snapshot(viewer), first)
                host.send_json({'type':'ping'})
                self.assertEqual(host.receive_json(), {'type':'pong'})

    def test_reconnect_replaces_same_client(self):
        with self.client.websocket_connect('/ws/session') as host:
            join(host, self.key, 'commercial'); host.receive_json()
            hello = {'type':'join','roomId':room_id(self.key),'role':'client','clientId':'f'*32,'choiceReceipts':True}
            with self.client.websocket_connect('/ws/session') as viewer:
                viewer.send_json(hello)
                viewer.receive_json(); viewer.receive_json()
                self.assertEqual(host.receive_json()['clientCount'], 1)
                with self.client.websocket_connect('/ws/session') as replacement:
                    replacement.send_json(hello)
                    replacement.receive_json(); replacement.receive_json()
                    self.assertEqual(host.receive_json()['clientCount'], 1)
                    with self.assertRaises(WebSocketDisconnect) as error:
                        viewer.receive_json()
                    self.assertEqual(error.exception.code, 4001)
                    replacement.send_json({'type':'ping'})
                    self.assertEqual(replacement.receive_json(), {'type':'pong'})
                self.assertEqual(host.receive_json()['clientCount'], 0)

    def test_reconnect_and_isolated_rooms(self):
        with self.client.websocket_connect("/ws/session") as host:
            join(host, self.key, "commercial")
            host.receive_json()
            with self.client.websocket_connect("/ws/session") as viewer:
                join(viewer, self.key, "client")
                viewer.receive_json()
                host.receive_json()
                send_snapshot(host, state())
                self.assertEqual(read_snapshot(viewer)["status"], "running")
                other_key = "e" * 64
                with self.client.websocket_connect("/ws/session") as other_host:
                    join(other_host, other_key, "commercial")
                    self.assertEqual(other_host.receive_json()["clientCount"], 0)
                    with self.client.websocket_connect("/ws/session") as other_viewer:
                        join(other_viewer, other_key, "client")
                        self.assertTrue(other_viewer.receive_json()["hostOnline"])
                        self.assertEqual(other_host.receive_json()["clientCount"], 1)
                        other_viewer.send_json({"type": "ping"})
                        self.assertEqual(other_viewer.receive_json(), {"type": "pong"})
                with self.client.websocket_connect("/ws/session") as replacement:
                    join(replacement, self.key, "commercial")
                    self.assertEqual(replacement.receive_json()["clientCount"], 1)
                    self.assertTrue(viewer.receive_json()["hostOnline"])
                    send_snapshot(replacement, state("paused"))
                    self.assertEqual(read_snapshot(viewer)["status"], "paused")
                self.assertEqual(viewer.receive_json(), {"type": "presence", "hostOnline": False})
                with self.client.websocket_connect("/ws/session") as again:
                    join(again, self.key, "commercial")
                    self.assertEqual(again.receive_json()["clientCount"], 1)
                    self.assertTrue(viewer.receive_json()["hostOnline"])
                    send_snapshot(again, state("running"))
                    self.assertEqual(read_snapshot(viewer)["status"], "running")


if __name__ == "__main__":
    unittest.main()
