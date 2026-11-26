/**
 * Controls that must not swallow a letter shortcut (H for focus mode, F for
 * full screen in the game).
 *
 * A letter key means something inside a select (type-ahead) or a text field, so
 * a letter there has to type rather than act. Range and checkbox inputs ignore
 * letters anyway, and keep focus after a drag, so the shortcut stays live in the
 * case where it is most likely to be wanted.
 */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  if (tag === 'SELECT' || tag === 'TEXTAREA') return true
  if (tag !== 'INPUT') return false
  return !['range', 'checkbox', 'radio', 'button'].includes((target as HTMLInputElement).type)
}
