import unittest
from logic import angle_delta, Debouncer, Motion
class Tests(unittest.TestCase):
 def test_wrap_both_ways(self):
  self.assertEqual(angle_delta(4090,4),10); self.assertEqual(angle_delta(4,4090),-10)
 def test_motion_reverse_and_reset(self):
  m=Motion(4); self.assertEqual(m.update(4094),0); self.assertEqual(m.update(2),1)
  self.assertEqual(m.update(4094),-1); m.reset(); self.assertEqual(m.update(3000),0)
 def test_remainder_and_clamp(self):
  m=Motion(4);m.update(0);self.assertEqual(m.update(3),0);self.assertEqual(m.update(4),1)
  m.reset();m.update(0);self.assertEqual(m.update(1000),127);self.assertEqual(m.update(1000),123)
 def test_debounce_and_six_key_limit(self):
  d=Debouncer(9);self.assertEqual(d.update([True]*9,0),set())
  self.assertEqual(d.update([True]*9,.009),set(range(6)))
  d.update([False]+[True]*8,.01)
  self.assertEqual(d.update([False]+[True]*8,.019),set(range(1,7)))
if __name__=='__main__':unittest.main()
