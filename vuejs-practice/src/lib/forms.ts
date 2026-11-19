export function submitOnEnter(event: KeyboardEvent) {
  // Some browsers report the Enter that confirms an IME candidate as key code 229.
  if (
    event.isComposing ||
    event.keyCode === 229 ||
    event.shiftKey ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey
  )
    return;

  event.preventDefault();
  if (event.repeat) return;

  const field = event.currentTarget as HTMLInputElement | HTMLTextAreaElement;
  field.form?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
}
