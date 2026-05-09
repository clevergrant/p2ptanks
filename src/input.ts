const held = new Set<string>();
const justPressed = new Set<string>();

window.addEventListener('keydown', (e) => {
  if (!held.has(e.code)) justPressed.add(e.code);
  held.add(e.code);
});
window.addEventListener('keyup', (e) => {
  held.delete(e.code);
});
window.addEventListener('blur', () => {
  held.clear();
  justPressed.clear();
});

export function isHeld(code: string): boolean {
  return held.has(code);
}

export function consumeKey(code: string): boolean {
  const was = justPressed.has(code);
  justPressed.delete(code);
  return was;
}

export function clearJustPressed(): void {
  justPressed.clear();
}
