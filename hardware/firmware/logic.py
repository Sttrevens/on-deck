"""Pure logic shared by the Pico firmware and local checks."""
def angle_delta(previous, current):
    """Shortest signed distance on the AS5600's 12-bit angle circle."""
    return ((current - previous + 2048) % 4096) - 2048

class Debouncer:
    def __init__(self, count, delay=0.008):
        self.stable = [False] * count
        self.observed = [False] * count
        self.changed_at = [0.0] * count
        self.delay = delay

    def update(self, raw, now):
        for i, pressed in enumerate(raw):
            if pressed != self.observed[i]:
                self.observed[i] = pressed
                self.changed_at[i] = now
            if now - self.changed_at[i] >= self.delay:
                self.stable[i] = self.observed[i]
        # Standard keyboard HID handles up to six simultaneous non-modifier keys.
        return {i for i, pressed in enumerate(self.stable) if pressed and sum(self.stable[:i]) < 6}

class Motion:
    def __init__(self, counts_per_pixel=8, direction=1):
        self.counts_per_pixel = counts_per_pixel
        self.direction = direction
        self.prev = None
        self.residual = 0

    def reset(self):
        self.prev = None
        self.residual = 0

    def update(self, angle):
        if self.prev is None:
            self.prev = angle
            return 0
        self.residual += self.direction * angle_delta(self.prev, angle)
        self.prev = angle
        # int() truncates toward zero, preserving symmetric motion near zero.
        x = int(self.residual / self.counts_per_pixel)
        x = max(-127, min(127, x))
        self.residual -= x * self.counts_per_pixel
        return x
