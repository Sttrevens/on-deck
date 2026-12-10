"""Raspberry Pi Pico CircuitPython: 9 arcade switches + AS5600 jog wheel.

HID keys 1..9, relative horizontal mouse movement.  Sensor missing or magnet
out of range causes a safe reset and no wheel output until it is healthy.
"""
import time
import board
import busio
import digitalio
import usb_hid
from adafruit_hid.keyboard import Keyboard
from adafruit_hid.keycode import Keycode
from adafruit_hid.mouse import Mouse
from logic import Debouncer, Motion

PINS = (board.GP2, board.GP3, board.GP4, board.GP5, board.GP6,
        board.GP7, board.GP8, board.GP9, board.GP10)
KEYS = (Keycode.ONE, Keycode.TWO, Keycode.THREE, Keycode.FOUR,
        Keycode.FIVE, Keycode.SIX, Keycode.SEVEN, Keycode.EIGHT, Keycode.NINE)
ADDR = 0x36
COUNTS_PER_PIXEL = 8
DIRECTION = 1  # change to -1 if clockwise is reversed
buttons = []
for pin in PINS:
    switch = digitalio.DigitalInOut(pin)
    switch.direction = digitalio.Direction.INPUT
    switch.pull = digitalio.Pull.UP
    buttons.append(switch)
keyboard = Keyboard(usb_hid.devices)
mouse = Mouse(usb_hid.devices)
i2c = busio.I2C(board.GP1, board.GP0, frequency=100000)
debounce = Debouncer(len(buttons))
motion = Motion(COUNTS_PER_PIXEL, DIRECTION)
active = set()
status_reg = bytes((0x0B,))
angle_reg = bytes((0x0C,))
status = bytearray(1)
angle = bytearray(2)
next_angle_at = 0.0

while True:
    now = time.monotonic()
    selected = debounce.update([not b.value for b in buttons], now)
    # Release first, so exchanging one key while six are held is safe.
    for i in active - selected:
        keyboard.release(KEYS[i])
    for i in selected - active:
        keyboard.press(KEYS[i])
    active = selected
    if now >= next_angle_at:
        next_angle_at = now + 0.010
        if i2c.try_lock():
            try:
                i2c.writeto_then_readfrom(ADDR, status_reg, status)
                # MD=1, ML=0 and MH=0: field detected in operating range.
                if status[0] & 0x20 and not status[0] & 0x18:
                    i2c.writeto_then_readfrom(ADDR, angle_reg, angle)
                    raw = ((angle[0] & 0x0F) << 8) | angle[1]
                    dx = motion.update(raw)
                    if dx:
                        mouse.move(x=dx)
                else:
                    motion.reset()
            except OSError:
                motion.reset()
            finally:
                i2c.unlock()
    time.sleep(0.002)
