"""Isolated radio state-machine tests: only synthetic references, no media fetching."""
import unittest
import sys, importlib.util; from pathlib import Path
spec=importlib.util.spec_from_file_location("chat_radio",Path(__file__).resolve().parents[1]/"app/services/chat_radio.py")
mod=importlib.util.module_from_spec(spec); sys.modules[spec.name]=mod; spec.loader.exec_module(mod)
RadioState,RadioError,authorized_sources,safe_media_path=mod.RadioState,mod.RadioError,mod.authorized_sources,mod.safe_media_path

def track(i):
    return {"id":i,"title":f"Fixture {i}","artist":"Fixture","duration_ms":10000,"audio_url":f"/music/fixture-{i}.wav"}

class RadioTests(unittest.TestCase):
    def setUp(self):
        self.s=RadioState()
    def add(self,i,who="a",key=None,t=1000):
        return self.s.request(track(i),who,who,key or f"key-{i}",t)
    def test_queue_and_clock(self):
        self.add(1);self.add(2)
        self.assertEqual(self.s.snapshot(4000)["position_ms"],3000)
        self.assertEqual(self.s.snapshot(12500)["current"]["track"]["id"],2)
        self.assertEqual(self.s.snapshot(12500)["position_ms"],1500)
        self.assertIsNone(self.s.snapshot(24000)["current"])
    def test_pause_resume_skip_and_dedup(self):
        self.add(1); self.add(2)
        self.s.control("pause","owner","ctl1",4000)
        self.assertEqual(self.s.snapshot(20000)["position_ms"],3000)
        self.s.control("resume","owner","ctl2",21000)
        self.assertEqual(self.s.snapshot(22000)["position_ms"],4000)
        self.s.control("skip","owner","ctl3",22000)
        self.s.control("skip","owner","ctl3",22001)
        self.assertEqual(self.s.snapshot(22001)["current"]["track"]["id"],2)
    def test_owner_cancel_and_request_idempotency(self):
        self.add(1);self.add(2)
        self.add(2,key="key-2")
        self.assertEqual(len(self.s.snapshot(1000)["queue"]),1)
        with self.assertRaises(RadioError): self.s.cancel("key-2","b",1000)
        self.s.cancel("key-2","a",1000)
        self.s.cancel("key-2","a",1000)
        self.add(2,key="key-2")
        self.assertEqual(self.s.snapshot(1000)["queue"],[])
    def test_persistence_and_room_independence(self):
        self.add(1); self.add(2)
        clone=RadioState(self.s.export())
        self.assertEqual(clone.snapshot(11001),self.s.snapshot(11001))
        self.assertIsNone(RadioState().snapshot(5000)["current"])
    def test_sources_are_explicit_and_local(self):
        self.assertEqual(authorized_sources(""),{})
        for url in ["https://music.example/song.mp3","//host/music/x.wav","/music/../secret.mp3","/music/%2e%2e/x.mp3","/music/a.mp3?token=x","/music/a.mp3#x","/music/a.js"]:
            self.assertFalse(safe_media_path(url),url)
        self.assertTrue(safe_media_path("/music/radio/a.wav"))
        self.assertEqual(authorized_sources('{"1": {"audio_url":"/music/radio/a.wav","duration_ms":10000}}')[1]["duration_ms"],10000)
    def test_queue_limit_and_request_conflict(self):
        self.add(1);self.add(2)
        with self.assertRaises(RadioError): self.add(3,key="key-2")
        self.add(3); self.add(4)
        with self.assertRaises(RadioError): self.add(5)

if __name__=="__main__":unittest.main()

