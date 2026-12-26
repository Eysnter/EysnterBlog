"""New parity tests. No real tracks or lyrics: fixture metadata only."""
import unittest
from app.services.chat_radio import RadioState, parse_authorized_lyrics
class RadioParityTests(unittest.TestCase):
    def test_rotation_and_history(self):
        tracks={i:{"id":i,"title":f"Fixture {i}","artist":"Fixture","duration_ms":1000,"audio_url":f"/music/radio/{i}.wav"} for i in [1,2,3]}
        radio=RadioState(catalog=tracks)
        radio.control("rotation-sequence","owner","m",1000)
        self.assertEqual(radio.snapshot(1000)["current"]["track"]["id"],1)
        self.assertEqual(radio.snapshot(2000)["current"]["track"]["id"],2)
        radio.request(tracks[1],"guest","Fixture","a",2100)
        self.assertEqual(radio.snapshot(3000)["current"]["requested_by"],"guest")
        history=radio.export()["history"]
        self.assertEqual([x["track_id"] for x in history[:2]],[2,1]);self.assertNotIn("audio_url",history[0])
        clone=RadioState(radio.export(),catalog=tracks)
        self.assertEqual(clone.snapshot(4100),radio.snapshot(4100))
        clone.control("rotation-off","owner","off",4100)
        self.assertIsNone(clone.snapshot(7000)["current"])
    def test_lyrics_parser(self):
        self.assertEqual(parse_authorized_lyrics("[ar:Fixture]\n[00:01.25]Testing words\n[00:04.00]Fixture line",5000),[{"at_ms":1250,"text":"Testing words"},{"at_ms":4000,"text":"Fixture line"}])
        self.assertEqual(parse_authorized_lyrics("[00:20.00]After track",5000),[])
if __name__=="__main__":unittest.main()
