"""Host-only simulated wiring check; does not replace a real Pico test."""
import sys, types, runpy, os
sys.path.insert(0,os.path.dirname(__file__))
clock=types.ModuleType('time'); clock.t=0.0
clock.monotonic=lambda: clock.t
def sleep(dt):
 clock.t += dt
 if clock.t > .12: raise StopIteration
clock.sleep=sleep
board=types.ModuleType('board')
for i in range(11): setattr(board,'GP'+str(i),i)
digitalio=types.ModuleType('digitalio');digitalio.Direction=types.SimpleNamespace(INPUT=1);digitalio.Pull=types.SimpleNamespace(UP=1)
class Pin:
 def __init__(self,p): self.pin=p
 @property
 def value(self): return not (self.pin==2 and .004 < clock.t < .040)
digitalio.DigitalInOut=Pin
busio=types.ModuleType('busio')
class I2C:
 def __init__(self,*a,**k):self.sample=0
 def try_lock(self):return True
 def unlock(self):pass
 def writeto_then_readfrom(self,addr,reg,out):
  if reg==b'\x0b':out[0]=0 if self.sample==2 else 0x20
  else:
   seq=[4090,4,2000,2008,2016,2024,2032,2040,2048,2056,2064,2072]; x=seq[min(self.sample,len(seq)-1)];out[0]=x>>8;out[1]=x&255
  if reg==b'\x0b' and self.sample==2:self.sample+=1
  if reg==b'\x0c':self.sample+=1
busio.I2C=I2C
usb=types.ModuleType('usb_hid');usb.devices=[]
hid=types.ModuleType('adafruit_hid');hid.__path__=[]
keymodule=types.ModuleType('adafruit_hid.keycode');keymodule.Keycode=type('Keycode',(),dict(zip(('ONE','TWO','THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE'),range(1,10))))
events=[]
class Keyboard:
 def __init__(self,*a):pass
 def press(self,k):events.append(('down',k))
 def release(self,k):events.append(('up',k))
class Mouse:
 def __init__(self,*a):pass
 def move(self,**kw):events.append(('move',kw['x']))
km=types.ModuleType('adafruit_hid.keyboard');km.Keyboard=Keyboard
mm=types.ModuleType('adafruit_hid.mouse');mm.Mouse=Mouse
sys.modules.update({'time':clock,'board':board,'digitalio':digitalio,'busio':busio,'usb_hid':usb,'adafruit_hid':hid,'adafruit_hid.keyboard':km,'adafruit_hid.mouse':mm,'adafruit_hid.keycode':keymodule})
try:runpy.run_path(os.path.join(os.path.dirname(__file__),'code.py'),run_name='__main__')
except StopIteration:pass
assert ('down',1) in events and ('up',1) in events, events
moves=[x for typ,x in events if typ=='move']
assert moves and max(map(abs,moves)) <= 2, moves
print('Simulated Pico loop: debounced key press/release, wheel wrap, and sensor-loss rebaseline passed:',events)
